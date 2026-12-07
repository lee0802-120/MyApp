/*
 * weather.js — [선택: 비동기 통신·API 연동] [선택: 상태 안내]
 * fetch로 Open-Meteo 예보 API(시간별 기온·강수확률·날씨 코드)와 지오코딩 API(위치 검색)를 조회한다.
 * 상태 안내: 불러오는 중 / 요청 실패(다시 시도) / 검색 결과 없음 / 입력 오류 / 처리 완료
 */
(function ($, App) {
    'use strict';

    const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
    const GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
    const TIMEOUT_MS = 10000;

    const $status = $('#weatherStatus');
    const $locStatus = $('#locStatus');
    const $locForm = $('#locForm');

    let hourly = null;       // { 'YYYY-MM-DDTHH:00': { temp, prob, code } }
    let status = 'idle';     // idle | loading | error | done
    let requestId = 0;       // 늦게 도착한 이전 요청 무시용

    /* ── 날씨 코드(WMO) 해석 ── */
    const RAIN = [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82];
    const SNOW = [71, 73, 75, 77, 85, 86];
    const STORM = [95, 96, 99];

    function describe(code, prob) {
        let d;
        if (code <= 1) d = { text: code === 0 ? '맑음' : '대체로 맑음', icon: 'sun', sky: 'clear' };
        else if (code === 2) d = { text: '구름 조금', icon: 'partly', sky: 'cloudy' };
        else if (code === 3) d = { text: '흐림', icon: 'cloud', sky: 'cloudy' };
        else if (code === 45 || code === 48) d = { text: '안개', icon: 'fog', sky: 'fog' };
        else if (SNOW.includes(code)) d = { text: '눈', icon: 'snow', sky: 'cloudy' };
        else if (STORM.includes(code)) d = { text: '뇌우', icon: 'storm', sky: 'cloudy' };
        else if (RAIN.includes(code)) d = { text: code < 60 ? '이슬비' : code >= 80 ? '소나기' : '비', icon: 'rain', sky: 'cloudy' };
        else d = { text: '흐림', icon: 'cloud', sky: 'cloudy' };

        const precipCode = RAIN.includes(code) || SNOW.includes(code) || STORM.includes(code);
        d.wet = precipCode || prob >= 50;
        d.kind = SNOW.includes(code) ? '눈' : '비';
        if (d.wet && !precipCode) {
            d.text = '비 올 수 있음';
            d.icon = 'rain';
        }
        return d;
    }

    /* ── 조회 함수 ── */
    function entry(key) {
        const h = hourly && hourly[key];
        return h ? { ...h, desc: describe(h.code, h.prob) } : null;
    }
    function at(dateKey, minutes) {
        const hour = Math.min(23, Math.max(0, Math.round(minutes / 60)));
        return entry(`${dateKey}T${String(hour).padStart(2, '0')}:00`);
    }
    function day(dateKey) {
        const list = [];
        for (let h = 0; h < 24; h++) list.push(entry(`${dateKey}T${String(h).padStart(2, '0')}:00`));
        return list;
    }

    /* ── 상태 문구 ── */
    function setStatus(next, $el, cls, message, retry) {
        if ($el === $status) status = next;
        $el.stop(true, true).attr('class', ($el === $status ? 'status ' : 'loc-status ') + cls).text(message);
        if (retry) $el.append($('<button type="button" class="link-btn" data-retry>').text('다시 시도'));
    }

    // fetch + 시간 초과 처리
    async function getJSON(url, params) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
        try {
            const res = await fetch(`${url}?${$.param(params)}`, { signal: controller.signal });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return await res.json();
        } finally {
            clearTimeout(timer);
        }
    }

    /* ── 예보 불러오기 ── */
    async function loadForecast() {
        const id = ++requestId;
        const dates = App.weekDates();
        const loc = App.state.location;

        hourly = null;
        setStatus('loading', $status, 'loading', `${loc.name} 날씨를 불러오는 중`);
        $(document).trigger('app:weather');

        try {
            const json = await getJSON(FORECAST_URL, {
                latitude: loc.lat,
                longitude: loc.lon,
                hourly: 'temperature_2m,precipitation_probability,weather_code',
                timezone: 'auto', // 선택한 지역의 현지 시각 기준으로 받기
                start_date: App.ymd(dates[0]),
                end_date: App.ymd(dates[dates.length - 1])
            });
            if (id !== requestId) return;

            const h = json.hourly;
            if (!h || !Array.isArray(h.time) || !h.time.length) throw new Error('빈 응답');
            const map = {};
            h.time.forEach((t, i) => {
                map[t] = {
                    temp: h.temperature_2m[i],
                    prob: h.precipitation_probability[i] ?? 0,
                    code: h.weather_code[i]
                };
            });
            hourly = map;
            setStatus('done', $status, 'quiet', '');
        } catch (err) {
            if (id !== requestId) return;
            hourly = null;
            const reason = err.name === 'AbortError' ? '응답이 너무 늦어요' : '네트워크 연결을 확인해 주세요';
            setStatus('error', $status, 'err', `날씨를 불러오지 못했어요. ${reason}.`, true);
        }
        $(document).trigger('app:weather');
    }

    /* ── 위치 검색 ── */
    // 지오코딩 API는 '서울'보다 '서울특별시'처럼 정식 이름을 잘 찾기 때문에 여러 이름을 동시에 조회한다.
    function candidates(q) {
        if (/[시군구도]$/.test(q) || !/[가-힣]/.test(q)) return [q];
        return [q, q + '시', q + '특별시', q + '광역시'];
    }

    async function searchLocation(q) {
        const results = await Promise.all(candidates(q).map(name =>
            getJSON(GEOCODE_URL, { name, count: 5, language: 'ko', format: 'json' })
                .then(json => json.results || [])
        ));
        const seen = new Set();
        return results.flat()
            .filter(r => !seen.has(r.id) && seen.add(r.id))
            .sort((a, b) =>
                (b.country_code === 'KR') - (a.country_code === 'KR') ||
                (b.population || 0) - (a.population || 0));
    }

    $locForm.on('submit', async function (e) {
        e.preventDefault();
        const $input = $('#locInput');
        const $btn = $locForm.find('button');
        const q = $.trim($input.val());

        if (!q) {
            setStatus(null, $locStatus, 'err', '검색할 지역 이름을 입력해 주세요.');
            $input.trigger('focus');
            return;
        }

        $btn.prop('disabled', true);
        setStatus(null, $locStatus, 'loading', `‘${q}’ 찾는 중`);
        try {
            const found = await searchLocation(q);
            if (!found.length) {
                setStatus(null, $locStatus, 'quiet', `‘${q}’을(를) 찾지 못했어요. ‘수원시’처럼 시·군 이름으로 검색해 보세요.`);
                return;
            }
            const r = found[0];
            const where = r.country_code === 'KR' ? (r.admin1 && r.admin1 !== r.name ? ` (${r.admin1})` : '') : ` (${r.country})`;
            setStatus(null, $locStatus, 'done', `위치를 ‘${r.name}${where}’(으)로 바꿨어요.`);
            $input.val('');
            App.setLocation({ name: r.name, lat: r.latitude, lon: r.longitude });
        } catch (err) {
            setStatus(null, $locStatus, 'err', '위치를 검색하지 못했어요. 잠시 후 다시 시도해 주세요.');
        } finally {
            $btn.prop('disabled', false);
        }
    });

    $(document).on('click', '[data-retry]', loadForecast);
    $(document).on('app:ready app:location', loadForecast);

    App.Weather = {
        ready: () => hourly !== null,
        status: () => status,
        at,
        day,
        describe
    };
})(jQuery, window.App);

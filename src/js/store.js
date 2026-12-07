/*
 * store.js — 앱 상태와 localStorage 저장, 공통 유틸
 * 상태가 바뀌면 jQuery 사용자 정의 이벤트를 발생시켜 다른 모듈이 화면을 다시 그리게 한다.
 *   app:change  수업 목록 / 통학 시간 변경
 *   app:day     선택한 요일 변경
 *   app:location 위치 변경
 */
window.App = window.App || {};

(function ($, App) {
    'use strict';

    const KEY = 'commute-weather-v1';
    const DAYS = ['월', '화', '수', '목', '금'];
    const DEFAULT_LOCATION = { name: '서울특별시', lat: 37.5665, lon: 126.978 };

    // 처음 방문했을 때 보여줄 예시 시간표
    const SAMPLE = [
        { day: 0, start: '09:00', end: '10:30', name: '웹프로그래밍', room: '공학관 301' },
        { day: 0, start: '13:00', end: '14:30', name: '자료구조', room: '공학관 205' },
        { day: 1, start: '10:30', end: '12:00', name: '영어회화', room: '인문관 102' },
        { day: 2, start: '09:00', end: '10:30', name: '운영체제', room: '공학관 402' },
        { day: 2, start: '13:00', end: '14:30', name: '데이터베이스', room: '공학관 305' },
        { day: 2, start: '16:30', end: '18:00', name: '웹프로그래밍', room: '공학관 301', items: [{ text: '노트북', done: false }] },
        { day: 3, start: '10:30', end: '12:00', name: '영어회화', room: '인문관 102' },
        { day: 4, start: '14:00', end: '17:00', name: '캡스톤디자인', room: '창업관 201', items: [{ text: '발표 자료', done: false }] }
    ];

    // 과목별 블록 색 (이름으로 고정 배정)
    const TONES = ['#d8e2ef', '#e9dfcf', '#dbe6d8', '#eddde2', '#e2dfee', '#efe5c8', '#d9e8e6', '#f0dcd2'];

    const state = {
        classes: [],
        commuteMin: 40,
        location: { ...DEFAULT_LOCATION },
        day: 0
    };

    /* ── 유틸 ── */
    function toMin(hhmm) {
        const [h, m] = String(hhmm).split(':').map(Number);
        return h * 60 + m;
    }
    function toHHMM(min) {
        const m = ((min % 1440) + 1440) % 1440;
        return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
    }
    function uid() {
        return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    }
    function ymd(date) {
        return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
    }
    function colorOf(name) {
        let hash = 0;
        for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
        return TONES[hash % TONES.length];
    }

    // 이번 주 월~금 날짜 (주말이면 다음 주)
    function weekDates() {
        const now = new Date();
        now.setHours(0, 0, 0, 0);
        const dow = now.getDay(); // 0=일 ... 6=토
        const offset = dow === 0 ? 1 : dow === 6 ? 2 : 1 - dow;
        const monday = new Date(now);
        monday.setDate(now.getDate() + offset);
        return DAYS.map((_, i) => {
            const d = new Date(monday);
            d.setDate(monday.getDate() + i);
            return d;
        });
    }
    function todayIndex() {
        const dow = new Date().getDay();
        return dow >= 1 && dow <= 5 ? dow - 1 : -1;
    }

    /* ── 저장 / 불러오기 ── */
    function normalize(c) {
        return {
            id: c.id || uid(),
            day: Number(c.day),
            start: c.start,
            end: c.end,
            name: String(c.name || '').trim(),
            room: String(c.room || '').trim(),
            memo: String(c.memo || ''),
            items: Array.isArray(c.items) ? c.items.map(it => ({ text: String(it.text), done: !!it.done })) : []
        };
    }

    function load() {
        let saved = null;
        try {
            saved = JSON.parse(localStorage.getItem(KEY));
        } catch (e) {
            saved = null;
        }
        if (saved && Array.isArray(saved.classes)) {
            state.classes = saved.classes.map(normalize);
            state.commuteMin = Number.isFinite(saved.commuteMin) ? saved.commuteMin : 40;
            if (saved.location && Number.isFinite(saved.location.lat)) state.location = saved.location;
        } else {
            state.classes = SAMPLE.map(normalize);
        }
        const t = todayIndex();
        state.day = t >= 0 ? t : 0;
    }

    function save() {
        try {
            localStorage.setItem(KEY, JSON.stringify({
                classes: state.classes,
                commuteMin: state.commuteMin,
                location: state.location
            }));
        } catch (e) {
            // 저장 공간을 쓸 수 없는 환경(시크릿 모드 등)에서도 화면은 계속 동작
        }
    }

    /* ── 조회 ── */
    function classesOn(day) {
        return state.classes
            .filter(c => c.day === day)
            .sort((a, b) => toMin(a.start) - toMin(b.start));
    }
    function getClass(id) {
        return state.classes.find(c => c.id === id) || null;
    }

    // 같은 요일에 시간이 겹치는 수업 찾기
    function findOverlap(day, start, end, exceptId) {
        const s = toMin(start), e = toMin(end);
        return classesOn(day).find(c => c.id !== exceptId && s < toMin(c.end) && toMin(c.start) < e) || null;
    }

    // 등교·하교 시각 계산: 첫 수업 시작 − 통학 시간 / 마지막 수업 종료
    function commuteOf(day) {
        const list = classesOn(day);
        if (!list.length) return null;
        const first = list[0];
        const last = list.reduce((a, b) => (toMin(b.end) > toMin(a.end) ? b : a));
        return {
            go: toMin(first.start) - state.commuteMin,
            back: toMin(last.end),
            first,
            last,
            count: list.length
        };
    }

    /* ── 입력 검사 ── */
    // 문제가 있으면 { field, message } 반환, 없으면 null
    function validate(data, exceptId) {
        if (!data.name) return { field: 'name', message: '과목명을 입력해 주세요.' };
        if (!data.start || !data.end) return { field: 'start', message: '시작과 종료 시각을 모두 입력해 주세요.' };
        if (toMin(data.end) <= toMin(data.start)) return { field: 'end', message: '종료 시각이 시작 시각보다 늦어야 해요.' };
        if (toMin(data.start) < 6 * 60 || toMin(data.end) > 23 * 60) return { field: 'start', message: '06:00 – 23:00 사이의 수업만 넣을 수 있어요.' };
        const hit = findOverlap(data.day, data.start, data.end, exceptId);
        if (hit) {
            return { field: 'start', message: `${DAYS[hit.day]}요일 ${hit.start}–${hit.end} ‘${hit.name}’ 수업과 시간이 겹쳐요.` };
        }
        return null;
    }

    /* ── 변경 ── */
    function changed() {
        save();
        $(document).trigger('app:change');
    }
    function addClass(data) {
        const c = normalize(data);
        state.classes.push(c);
        changed();
        $(document).trigger('app:added', [c.id]);
        return c;
    }
    function updateClass(id, data) {
        const c = getClass(id);
        if (!c) return;
        Object.assign(c, normalize({ ...c, ...data, id }));
        changed();
    }
    function removeClass(id) {
        state.classes = state.classes.filter(c => c.id !== id);
        changed();
    }
    function setCommute(min) {
        state.commuteMin = min;
        changed();
    }
    function setDay(day) {
        if (day === state.day) return;
        state.day = day;
        $(document).trigger('app:day');
    }
    function setLocation(loc) {
        state.location = loc;
        save();
        $(document).trigger('app:location');
    }

    Object.assign(App, {
        DAYS, state,
        toMin, toHHMM, ymd, colorOf, weekDates, todayIndex,
        load, classesOn, getClass, commuteOf, validate,
        addClass, updateClass, removeClass, setCommute, setDay, setLocation
    });
})(jQuery, window.App);

/*
 * chart.js — [선택: 외부 라이브러리] Chart.js로 시간별 기온·강수확률 그래프
 * 막대: 강수확률(50% 이상은 진하게) / 선: 기온
 * 직접 만든 Chart.js 플러그인으로 등교·하교 시각(점선)과 그날 수업 시간(아래 막대)을 함께 그린다.
 */
(function ($, App) {
    'use strict';

    if (typeof Chart === 'undefined') return;

    const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    const COLOR = {
        ink: css('--ink'), ink2: css('--ink-2'), muted: css('--muted'), rule: css('--rule'),
        rain: css('--rain'), rainSoft: css('--rain-soft')
    };

    Chart.defaults.font.family = '"Pretendard", -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    Chart.defaults.font.size = 12;
    Chart.defaults.color = COLOR.muted;

    // 시각(분)을 x축 픽셀로: 카테고리 축 두 눈금 사이를 비율로 나눈다
    function xOf(scale, minutes, startH) {
        const pos = minutes / 60 - startH;
        const i = Math.floor(pos);
        const step = scale.getPixelForValue(1) - scale.getPixelForValue(0);
        return scale.getPixelForValue(0) + step * i + step * (pos - i);
    }

    // 등교·하교 점선과 수업 시간 막대를 그리는 플러그인
    const scheduleMarks = {
        id: 'scheduleMarks',
        afterDatasetsDraw(chart, args, opts) {
            const { ctx, chartArea, scales } = chart;
            if (!opts || typeof opts.startH !== 'number') return;
            ctx.save();

            (opts.classes || []).forEach(([s, e]) => {
                const x1 = Math.max(chartArea.left, xOf(scales.x, s, opts.startH));
                const x2 = Math.min(chartArea.right, xOf(scales.x, e, opts.startH));
                ctx.fillStyle = COLOR.ink2;
                ctx.fillRect(x1, chartArea.bottom + 6, x2 - x1, 4);
            });

            ctx.font = '600 12.5px ' + Chart.defaults.font.family;
            ctx.textAlign = 'center';
            (opts.marks || []).forEach(m => {
                const x = xOf(scales.x, m.minutes, opts.startH);
                ctx.strokeStyle = COLOR.ink;
                ctx.lineWidth = 1;
                ctx.setLineDash([3, 3]);
                ctx.beginPath();
                ctx.moveTo(x, chartArea.top - 6);
                ctx.lineTo(x, chartArea.bottom);
                ctx.stroke();
                ctx.setLineDash([]);
                ctx.fillStyle = COLOR.ink;
                const half = ctx.measureText(m.label).width / 2;
                const tx = Math.min(Math.max(x, chartArea.left + half), chartArea.right - half);
                ctx.fillText(m.label, tx, chartArea.top - 12);
            });
            ctx.restore();
        }
    };

    let chart = null;

    function build() {
        const ctx = document.getElementById('chart');
        chart = new Chart(ctx, {
            data: {
                labels: [],
                datasets: [
                    {
                        type: 'line', label: '기온', data: [], yAxisID: 'y1', order: 0,
                        borderColor: COLOR.ink, borderWidth: 1.75, tension: 0.3,
                        pointRadius: 2.5, pointBackgroundColor: COLOR.ink, pointHoverRadius: 4
                    },
                    {
                        type: 'bar', label: '강수확률', data: [], yAxisID: 'y', order: 1,
                        backgroundColor: [], barPercentage: 0.5, categoryPercentage: 0.9
                    }
                ]
            },
            options: {
                maintainAspectRatio: false,
                animation: { duration: 400 },
                layout: { padding: { top: 26 } },
                interaction: { mode: 'index', intersect: false },
                scales: {
                    x: { grid: { display: false }, border: { color: COLOR.ink }, ticks: { padding: 16, maxRotation: 0, autoSkipPadding: 8 } },
                    y: {
                        min: 0, max: 100, position: 'left',
                        ticks: { stepSize: 50, callback: v => v + '%' },
                        grid: { color: COLOR.rule }, border: { display: false }
                    },
                    y1: {
                        position: 'right', grid: { display: false }, border: { display: false },
                        ticks: { maxTicksLimit: 4, callback: v => v + '°' }
                    }
                },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: COLOR.ink, titleColor: '#fff', bodyColor: '#fff',
                        cornerRadius: 2, displayColors: false, padding: 10,
                        callbacks: {
                            title: items => items[0].label + '시',
                            label: item => item.dataset.type === 'line'
                                ? `기온 ${item.raw}°`
                                : `강수확률 ${item.raw}%`
                        }
                    },
                    scheduleMarks: {}
                }
            },
            plugins: [scheduleMarks]
        });
    }

    function render() {
        const $empty = $('#chartEmpty');
        const $canvas = $('#chart');
        const W = App.Weather;

        if (!W || !W.ready()) {
            $canvas.css('visibility', 'hidden');
            const s = W ? W.status() : 'idle';
            $empty.show().attr('class', 'chart-empty ' + (s === 'error' ? 'err' : s === 'loading' ? 'loading' : ''))
                .text(s === 'error' ? '날씨를 불러오지 못해 그래프를 그릴 수 없어요' : s === 'loading' ? '그래프를 준비하는 중' : '');
            return;
        }

        const date = App.weekDates()[App.state.day];
        const times = App.commuteOf(App.state.day);
        const startH = Math.min(7, times ? Math.floor(times.go / 60) : 7);
        const endH = Math.max(21, times ? Math.ceil(times.back / 60) : 21);
        const all = W.day(App.ymd(date));
        const hours = [];
        for (let h = Math.max(0, startH); h <= Math.min(23, endH); h++) hours.push(h);
        const rows = hours.map(h => all[h]);

        if (!chart) build();
        chart.data.labels = hours.map(String);
        chart.data.datasets[0].data = rows.map(r => (r ? Math.round(r.temp * 10) / 10 : null));
        chart.data.datasets[1].data = rows.map(r => (r ? r.prob : null));
        chart.data.datasets[1].backgroundColor = rows.map(r => (r && r.prob >= 50 ? COLOR.rain : COLOR.rainSoft));

        const temps = rows.filter(Boolean).map(r => r.temp);
        chart.options.scales.y1.suggestedMin = Math.floor(Math.min(...temps) - 3);
        chart.options.scales.y1.suggestedMax = Math.ceil(Math.max(...temps) + 3);

        chart.options.plugins.scheduleMarks = {
            startH: hours[0],
            marks: times ? [
                { minutes: times.go, label: '등교 ' + App.toHHMM(times.go) },
                { minutes: times.back, label: '하교 ' + App.toHHMM(times.back) }
            ] : [],
            classes: App.classesOn(App.state.day).map(c => [App.toMin(c.start), App.toMin(c.end)])
        };
        chart.update();

        $('#chartRange').text(`${hours[0]}시 – ${hours[hours.length - 1]}시`);
        $empty.hide();
        $canvas.css('visibility', 'visible');
    }

    $(document).on('app:ready app:change app:day app:weather', render);
})(jQuery, window.App);

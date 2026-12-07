/*
 * effects.js — [선택: jQuery 확장] 시각 효과와 메서드 체이닝을 활용한 추가 상호작용
 *  1) 요일을 바꾸면 브리핑이 흐려졌다 나타나고, 등교·하교 줄이 차례로 등장
 *  2) 등교·하교 때 비(눈)가 오면 브리핑 뒤로 빗줄기(눈송이)가 내리는 애니메이션
 *  3) 우산 안내 문구를 좌우로 흔들어 강조
 *  4) 새로 추가한 수업 블록을 깜빡여 위치를 알려줌
 * 필수 기능(시간표·요일·편집)과 별개로 동작하며, 움직임 줄이기 설정을 켠 사용자에게는 끈다.
 */
(function ($, App) {
    'use strict';

    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const $fx = $('#rainfx');
    let raining = null; // null | '비' | '눈'

    /* 1) 요일 전환 */
    $(document).on('app:day', function () {
        if (reduceMotion) return;
        $('#hero .hero-text').stop(true).css('opacity', 0).animate({ opacity: 1 }, 260);
        $('#commuteTable tr').stop(true, true).hide().each(function (i) {
            $(this).delay(80 + i * 120).fadeIn(220);
        });
    });

    /* 2) 비·눈 애니메이션 */
    function fall($drop) {
        if (!raining) return;
        const snow = raining === '눈';
        $drop.stop(true)
            .css({ left: Math.random() * $fx.width(), top: -20, opacity: 0 })
            .delay(Math.random() * 1600)
            .animate({ opacity: snow ? 0.45 : 0.28 }, 120)
            .animate({ top: $fx.height() + 10, left: '+=' + (snow ? Math.random() * 40 - 20 : -12) }, {
                duration: (snow ? 4200 : 900) + Math.random() * 500,
                easing: 'linear',
                complete: () => fall($drop)
            });
    }

    function startWeather(kind) {
        if (reduceMotion || raining === kind) return;
        stopWeather();
        raining = kind;
        const count = kind === '눈' ? 18 : 28;
        for (let i = 0; i < count; i++) {
            fall($('<span class="drop">').toggleClass('flake', kind === '눈').appendTo($fx));
        }
    }

    function stopWeather() {
        raining = null;
        $fx.children().stop(true).fadeOut(250, function () { $(this).remove(); });
    }

    /* 3) 우산 안내 흔들기 */
    function shake($el) {
        $el.stop(true).css('left', 0)
            .animate({ left: -5 }, 60)
            .animate({ left: 5 }, 60)
            .animate({ left: -3 }, 60)
            .animate({ left: 3 }, 60)
            .animate({ left: 0 }, 60);
    }

    let lastKey = '';
    $(document).on('app:briefed', function (e, info) {
        if (info.wet) startWeather(info.kind);
        else stopWeather();

        // 같은 브리핑이 다시 그려질 때는 흔들지 않는다
        const key = `${App.state.day}|${$('#advice').text()}`;
        if (!reduceMotion && info.wet && key !== lastKey) shake($('#advice'));
        lastKey = key;
    });

    /* 4) 새 수업 블록 강조 */
    $(document).on('app:added', function (e, id) {
        const $block = $(`#timetable .cls[data-id="${id}"]`);
        if (!$block.length || reduceMotion) return;
        $block.hide().fadeIn(250).fadeTo(160, 0.4).fadeTo(160, 1).fadeTo(160, 0.4).fadeTo(160, 1);
    });
})(jQuery, window.App);

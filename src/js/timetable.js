/*
 * timetable.js — [핵심 기능 ①] 시간표 수업 추가·삭제와 주간 시간표 그리기
 * jQuery 이벤트 처리: 폼 submit, 블록 click, 삭제 버튼 click, 요일 머리글 click
 * jQuery DOM 조작: 시간표 격자와 수업 블록을 생성·삭제, 입력 오류 표시
 */
(function ($, App) {
    'use strict';

    const $tt = $('#timetable');
    const $form = $('#addForm');
    const $status = $('#formStatus');
    let statusTimer = null;

    function showStatus(type, message) {
        clearTimeout(statusTimer);
        $status.attr('class', 'form-status ' + type).text(message);
        if (type === 'done') {
            statusTimer = setTimeout(() => $status.fadeOut(300, () => $status.text('').show()), 3000);
        }
    }

    function render() {
        const { DAYS, state, toMin } = App;
        const dates = App.weekDates();
        const today = App.todayIndex();

        // 표시 범위: 기본 9–18시, 수업이 벗어나면 넓힌다
        let startH = 9, endH = 18;
        state.classes.forEach(c => {
            startH = Math.min(startH, Math.floor(toMin(c.start) / 60));
            endH = Math.max(endH, Math.ceil(toMin(c.end) / 60));
        });
        const hours = endH - startH;
        const pct = min => ((min - startH * 60) / (hours * 60)) * 100;

        $tt.empty();

        // 머리글
        $('<div class="tt-head corner">').appendTo($tt);
        DAYS.forEach((d, i) => {
            const date = dates[i];
            $('<button type="button" class="tt-head">')
                .toggleClass('selected', i === state.day)
                .attr('data-day', i)
                .append(document.createTextNode(d))
                .append($('<small>').text(`${date.getMonth() + 1}.${date.getDate()}${i === today ? ' 오늘' : ''}`))
                .appendTo($tt);
        });

        // 시간 눈금
        const $hours = $('<div class="tt-hours">').css('height', `calc(var(--row) * ${hours})`);
        for (let h = startH; h < endH; h++) {
            $('<span>').text(h).css('top', pct(h * 60) + '%').appendTo($hours);
        }
        $tt.append($hours);

        // 요일별 열과 수업 블록
        DAYS.forEach((_, i) => {
            const $col = $('<div class="tt-col">')
                .toggleClass('selected', i === state.day)
                .css('height', `calc(var(--row) * ${hours})`);

            App.classesOn(i).forEach(c => {
                const top = pct(toMin(c.start));
                const height = pct(toMin(c.end)) - top;
                const $block = $('<div class="cls" role="button" tabindex="0">')
                    .attr({ 'data-id': c.id, title: `${c.name} ${c.start}–${c.end}` })
                    .css({ top: `calc(${top}% + 2px)`, height: `calc(${height}% - 4px)`, background: App.colorOf(c.name) })
                    .append($('<b>').text(c.name))
                    .append($('<span>').text(c.room || `${c.start}–${c.end}`))
                    .append($('<button type="button" class="x" aria-label="삭제">').text('×'));
                $col.append($block);
            });
            $tt.append($col);
        });

        if (!state.classes.length) {
            $('<p class="tt-empty">').text('아직 등록한 수업이 없어요. 오른쪽에서 첫 수업을 추가해 보세요.').appendTo($tt);
        }
    }

    /* ── 이벤트 ── */

    // 수업 추가
    $form.on('submit', function (e) {
        e.preventDefault();
        $form.find('.invalid').removeClass('invalid');

        const data = {
            name: $.trim($('#fName').val()),
            day: Number($('#fDay').val()),
            start: $('#fStart').val(),
            end: $('#fEnd').val(),
            room: $.trim($('#fRoom').val())
        };

        const problem = App.validate(data);
        if (problem) {
            const fieldMap = { name: '#fName', start: '#fStart', end: '#fEnd' };
            $(fieldMap[problem.field]).addClass('invalid').trigger('focus');
            showStatus('err', problem.message);
            return;
        }

        App.addClass(data);
        showStatus('done', `‘${data.name}’ 수업을 ${App.DAYS[data.day]}요일 ${data.start}에 추가했어요.`);
        $('#fName, #fRoom').val('');
        App.setDay(data.day);
    });

    // 입력을 고치면 오류 표시를 지운다
    $form.on('input change', '.invalid', function () {
        $(this).removeClass('invalid');
    });

    // 블록 삭제
    $tt.on('click', '.cls .x', function (e) {
        e.stopPropagation();
        const $block = $(this).closest('.cls');
        const c = App.getClass($block.data('id'));
        if (!c || !window.confirm(`‘${c.name}’ (${App.DAYS[c.day]} ${c.start}) 수업을 삭제할까요?`)) return;
        $block.fadeOut(200, () => {
            App.removeClass(c.id);
            showStatus('done', `‘${c.name}’ 수업을 삭제했어요.`);
        });
    });

    // 블록 클릭 → 상세 편집 (modal.js)
    $tt.on('click', '.cls', function () {
        $(document).trigger('app:edit', [$(this).data('id')]);
    });
    $tt.on('keydown', '.cls', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            $(this).trigger('click');
        }
    });

    // 요일 머리글 클릭 → 그 요일 선택
    $tt.on('click', '.tt-head[data-day]', function () {
        App.setDay(Number($(this).data('day')));
    });

    $(document).on('app:ready app:change app:day', render);

    // 폼의 요일 기본값을 선택한 요일로 맞춘다
    $(document).on('app:ready app:day', () => $('#fDay').val(App.state.day));
})(jQuery, window.App);

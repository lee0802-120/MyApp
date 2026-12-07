/*
 * modal.js — [핵심 기능 ③] 수업 상세 편집
 * 시간표 블록을 누르면 열리는 창에서 과목·시간·강의실·메모·챙길 것을 수정하거나 수업을 삭제한다.
 * jQuery 이벤트 처리: 열기/닫기 click, Esc keydown, 체크리스트 추가·체크·삭제, 저장 submit
 * jQuery DOM 조작: 입력값 채우기, 체크리스트 항목 생성·삭제, 오류 표시
 */
(function ($, App) {
    'use strict';

    const $modal = $('#modal');
    const $form = $('#editForm');
    const $items = $('#eItems');
    const $status = $('#editStatus');

    let editingId = null;
    let draftItems = []; // 저장 전까지는 사본에서 편집

    function renderItems() {
        $items.empty();
        if (!draftItems.length) {
            $('<li class="none">').text('아직 없어요. 수업에 가져갈 물건을 적어 두세요.').appendTo($items);
            return;
        }
        draftItems.forEach((it, i) => {
            const $li = $('<li>').attr('data-i', i).toggleClass('checked', it.done);
            const $label = $('<label>')
                .append($('<input type="checkbox">').prop('checked', it.done))
                .append($('<span>').text(it.text));
            $li.append($label, $('<button type="button" class="icon-btn" aria-label="항목 삭제">').text('×'));
            $items.append($li);
        });
    }

    function open(id) {
        const c = App.getClass(id);
        if (!c) return;
        editingId = id;
        draftItems = c.items.map(it => ({ ...it }));

        $('#modalTitle').text(`${c.name} 수정`);
        $('#eName').val(c.name);
        $('#eDay').val(c.day);
        $('#eStart').val(c.start);
        $('#eEnd').val(c.end);
        $('#eRoom').val(c.room);
        $('#eMemo').val(c.memo);
        $('#eItemInput').val('');
        $form.find('.invalid').removeClass('invalid');
        $status.attr('class', 'form-status').text('');
        renderItems();

        $modal.removeAttr('hidden').hide().fadeIn(150);
        $('#eName').trigger('focus');
    }

    function close() {
        $modal.fadeOut(120, () => {
            $modal.attr('hidden', true);
            const $back = $(`#timetable .cls[data-id="${editingId}"]`);
            editingId = null;
            $back.trigger('focus');
        });
    }

    function addItem() {
        const $input = $('#eItemInput');
        const text = $.trim($input.val());
        if (!text) {
            $input.addClass('invalid').trigger('focus');
            $status.attr('class', 'form-status err').text('챙길 물건 이름을 입력해 주세요.');
            return;
        }
        if (draftItems.some(it => it.text === text)) {
            $input.addClass('invalid');
            $status.attr('class', 'form-status err').text(`‘${text}’은(는) 이미 목록에 있어요.`);
            return;
        }
        draftItems.push({ text, done: false });
        $input.val('').removeClass('invalid').trigger('focus');
        $status.text('');
        renderItems();
        $items.children().last().hide().slideDown(150);
    }

    /* ── 이벤트 ── */
    $(document).on('app:edit', (e, id) => open(id));

    $modal.on('click', '[data-close]', close);
    $modal.on('click', function (e) {
        if (e.target === this) close(); // 바깥 영역 클릭
    });
    $(document).on('keydown', function (e) {
        if (e.key === 'Escape' && editingId) close();
    });

    $('#eItemAdd').on('click', addItem);
    $('#eItemInput').on('keydown', function (e) {
        if (e.key === 'Enter') {
            e.preventDefault();
            addItem();
        }
    });

    $items.on('change', 'input[type="checkbox"]', function () {
        const i = Number($(this).closest('li').data('i'));
        draftItems[i].done = this.checked;
        $(this).closest('li').toggleClass('checked', this.checked);
    });
    $items.on('click', '.icon-btn', function () {
        const $li = $(this).closest('li');
        const i = Number($li.data('i'));
        $li.slideUp(150, () => {
            draftItems.splice(i, 1);
            renderItems();
        });
    });

    $form.on('input change', '.invalid', function () {
        $(this).removeClass('invalid');
    });

    $form.on('submit', function (e) {
        e.preventDefault();
        $form.find('.invalid').removeClass('invalid');
        const data = {
            name: $.trim($('#eName').val()),
            day: Number($('#eDay').val()),
            start: $('#eStart').val(),
            end: $('#eEnd').val(),
            room: $.trim($('#eRoom').val()),
            memo: $('#eMemo').val(),
            items: draftItems
        };
        const problem = App.validate(data, editingId);
        if (problem) {
            const fieldMap = { name: '#eName', start: '#eStart', end: '#eEnd' };
            $(fieldMap[problem.field]).addClass('invalid').trigger('focus');
            $status.attr('class', 'form-status err').text(problem.message);
            return;
        }
        App.updateClass(editingId, data);
        $('#formStatus').attr('class', 'form-status done').text(`‘${data.name}’ 수업을 수정했어요.`);
        if (data.day !== App.state.day) App.setDay(data.day);
        close();
    });

    $('#eDelete').on('click', function () {
        const c = App.getClass(editingId);
        if (!c || !window.confirm(`‘${c.name}’ (${App.DAYS[c.day]} ${c.start}) 수업을 삭제할까요?`)) return;
        App.removeClass(c.id);
        $('#formStatus').attr('class', 'form-status done').text(`‘${c.name}’ 수업을 삭제했어요.`);
        close();
    });
})(jQuery, window.App);

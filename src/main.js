/*
 * main.js — 앱 시작
 * 각 모듈(js/*.js)은 문서 준비 시점에 이벤트를 등록해 두고,
 * 여기서 저장된 상태를 불러온 뒤 app:ready 이벤트로 첫 화면을 그리게 한다.
 */
$(function () {
    App.load();
    $(document).trigger('app:ready');
});

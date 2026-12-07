# 등굣길 날씨

내 수업 시간표를 등록하면 **집을 나서는 시각(등교)과 돌아오는 시각(하교)의 날씨만** 콕 집어 알려주는 웹앱입니다.
"등교할 땐 맑고, 하교할 땐 비가 와요 — 우산을 챙기세요"처럼 한 문장으로 오늘의 등굣길을 정리해 줍니다.

- 배포 주소: https://lee0802-120.github.io/MyApp/
- 사용 기술: HTML, CSS, JavaScript, jQuery 3.7.1, Chart.js 4.4.1, Open-Meteo API(fetch)

## 기능 구성

### 필수 항목 — 핵심 기능 3개 (jQuery 이벤트 처리 + DOM 조작)

날씨 API 없이도 동작하는 기능입니다.

| 기능 | 내용 | jQuery 이벤트 처리 | jQuery DOM 조작 | 파일 |
|---|---|---|---|---|
| ① 시간표 관리 | 수업 추가·삭제, localStorage 저장 | 폼 `submit`, 삭제 버튼 `click` | 시간표 격자·수업 블록 생성/삭제, 오류 표시 | `js/timetable.js`, `js/store.js` |
| ② 요일 선택과 등하교 시각 계산 | 첫 수업 시작 − 통학 시간 = 등교, 마지막 수업 종료 = 하교 | 요일 탭 `click`, 통학 시간 `input`/`change` | 요일 탭 생성, 브리핑 문장·등하교 표·챙길 것 갱신 | `js/briefing.js` |
| ③ 수업 상세 편집 | 과목·시간·강의실·메모 수정, 챙길 것 체크리스트, 삭제 | 블록 `click`, `Esc` `keydown`, 체크박스 `change` | 편집 창 입력값 채우기, 체크리스트 항목 추가/삭제 | `js/modal.js` |

### 선택 항목 (4개 구현)

| 항목 | 구현 내용 | 파일 |
|---|---|---|
| 외부 라이브러리 | **Chart.js**로 시간별 기온(선)·강수확률(막대) 그래프. 직접 만든 Chart.js 플러그인으로 등교·하교 시각 점선과 수업 시간 막대를 함께 그림 | `js/chart.js` |
| 비동기 통신·API 연동 | **fetch**로 Open-Meteo 예보 API(이번 주 시간별 날씨)와 지오코딩 API(위치 검색) 조회. `Promise.all`로 '서울 → 서울특별시'처럼 여러 이름을 동시에 검색 | `js/weather.js` |
| 상태 안내 | 불러오는 중 / 요청 실패(다시 시도 버튼) / 검색 결과 없음 / 입력 오류(과목명 누락, 시간 역전, 시간 겹침, 통학 시간 범위) / 처리 완료 / 수업 없는 날 | `js/weather.js`, `js/timetable.js`, `js/modal.js` |
| jQuery 확장 | 요일 전환 시 브리핑 페이드와 등하교 줄 순차 등장(`delay().fadeIn()`), 비·눈 오는 날 빗줄기 애니메이션(`animate` 반복), 우산 안내 흔들기(`animate` 체이닝), 새 수업 블록 깜빡임(`fadeTo` 체이닝) | `js/effects.js` |

## 폴더 구조

```
index.html          배포 주소 접속 시 src/ 로 이동
src/
  index.html        화면 구조
  main.css          스타일
  main.js           앱 시작 (상태 불러오기 → app:ready 이벤트)
  js/
    store.js        상태·localStorage·공통 함수, 변경 시 사용자 정의 이벤트 발생
    timetable.js    핵심 ① 시간표
    briefing.js     핵심 ② 요일·등하교 브리핑
    modal.js        핵심 ③ 수업 편집
    weather.js      선택: fetch·상태 안내
    chart.js        선택: Chart.js
    effects.js      선택: jQuery 확장
design/mockup.html  디자인 초안
```

모듈끼리는 jQuery 사용자 정의 이벤트(`app:change`, `app:day`, `app:weather` 등)로 연결됩니다.
상태가 바뀌면 `store.js`가 이벤트를 발생시키고, 각 모듈이 자기 영역을 다시 그립니다.

## 실행 방법

외부 라이브러리는 CDN으로 불러오므로 설치가 필요 없습니다. 로컬 서버로 열어 주세요.

```bash
python3 -m http.server 8000
```

브라우저에서 http://localhost:8000/src/ 접속

## 데이터 출처

날씨 데이터: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0)

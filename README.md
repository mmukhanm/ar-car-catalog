# AR Garage — AR-автокаталог (12 моделей)

Лёгкое веб-приложение (PWA, статический сайт): наводите камеру телефона на QR-код машины — над кодом появляется 3D-модель в стиле голограммы. Внизу кнопка **Info** с характеристиками, кнопки деталей (4 двери, капот, багажник, диски, салон) открывают/анимируют части кузова и показывают инструкцию.

Работает в мобильном Safari (iOS 15+), Chrome/Android и на десктопе. Без камеры — каталог с 3D-просмотром (вращение мышью/пальцем).

## Запуск

```bash
npm install
npm run dev        # http://localhost:5173 (камера работает на localhost)
npm run build      # сборка в dist/ — это обычная статика, кладётся на любой хостинг
npm run preview    # просмотр собранной версии
```

Камера в браузере работает **только по HTTPS** (или на localhost). Для телефона задеплойте `dist/` на GitHub Pages / Netlify / Vercel / Cloudflare Pages.

### GitHub Pages
В репозитории уже есть `.github/workflows/pages.yml`. Workflow собирает проект и публикует `dist/` в ветку `gh-pages` (Settings → Pages → Source: Deploy from a branch → `gh-pages`). Сайт появится по адресу `https://<логин>.github.io/ar-car-catalog/`.

## Постер с QR (PNG)

* В приложении: кнопка **🖼 Постер** → «Скачать PNG». QR-коды автоматически ведут на текущий адрес сайта.
* Готовый файл: `poster/ar-car-catalog-poster.png` (A4, 2480×3508, 300 dpi) и отдельные QR в `poster/qr/<id>.png` (800×800, для печати крупнее).
* Пересобрать под свой адрес: `npm run build && npm run poster -- https://ваш-домен/путь/`
* Проверить, что все QR читаются: `npm run test:qr`

QR содержит `https://…/?car=<id>`. Обычная камера телефона откроет сайт сразу на нужной машине; встроенный AR-сканер понимает и URL, и короткий формат `arcar:<id>`.

## Как устроено

| Часть | Решение |
|---|---|
| 3D | three.js + реальные GLB-модели с Sketchfab (CC BY) для 11 машин (`src/three/glbCar.js`), масштаб по реальной длине, краска кузова в цвет фото; для ROX 01 — процедурная модель по реальным габаритам (`src/three/carBuilder.js`) |
| Фото | реальные фото с Wikimedia Commons (CC BY-SA / CC0): `public/photos/*.jpg`, атрибуция — `public/photos/credits.json`, загружаются скриптом `scripts/fetch-photos.mjs` в GitHub Actions |
| AR | `getUserMedia` + jsQR в Web Worker → 4 угла QR → гомография → 3D-поза (`src/ar/pose.js`). Не требует WebXR, поэтому работает и на iPhone |
| Голограмма | свой шейдер: френель-свечение, бегущие сканлайны, мерцание, подставка с кольцами и световым конусом |
| Детали | двери на петлях, капот, крышка багажника / дверь багажа, диски (вращение + выдвижение), салон (вид с места водителя; в AR — режим «рентген») |
| Производительность | ~190 КБ gzip всего JS; three.js и jsQR грузятся лениво; DPR ≤ 1.6 на телефонах; тень — текстура вместо shadow map |
| PWA | manifest + service worker (офлайн-кэш после первого открытия) |

## Каталог

* **Седаны:** Hyundai Elantra (2024–2026), Hyundai Sonata (2024–2026), Kia K5 (2024–2026), Toyota Camry XV80
* **Кроссоверы:** Hyundai Mufasa (2024–2025), Hyundai Tucson (2025–2026), Kia Sportage (2024–2026), Kia Seltos (2024–2026)
* **Внедорожники:** Toyota Land Cruiser Prado J250, Lexus LX 600, Land Rover Range Rover L460, ROX 01

Характеристики — в `src/data/cars.js` (открытые источники: сайты производителей, auto-data.net, Wikipedia). Значения с «≈» приблизительные: зависят от рынка и комплектации. «Prado 300» из задания трактуется как актуальный Land Cruiser Prado J250 (2024+).

## Что упрощено

* 3D-модели — работы независимых авторов Sketchfab, а не заводские CAD-данные: детализация разная (Seltos — фотограмметрия без салона, Sportage — упрощённые материалы, Sonata — модель без текстур, раскрашена по материалам). Range Rover — модель предыдущего поколения L405: свободной модели L460 с текстурами нет. Где деталь вырезана из цельного кузова, линия разреза повторяет зазор приблизительно.
* ROX 01 — процедурная модель: свободной 3D-модели нет.
* Фокусное расстояние камеры телефона берётся типовым (≈ 65° по длинной стороне), без калибровки — на глаз модель стоит на коде устойчиво.
* Модель держится над QR, пока код в кадре; кнопка **📌 Закрепить** фиксирует её на экране, чтобы спокойно крутить пальцем.

## 3D-модели (Sketchfab, лицензия CC BY 4.0)

* Hyundai Elantra: [«2025 Hyundai Elantra»](https://sketchfab.com/3d-models/2025-hyundai-elantra-fe9882284c6b43ffbf671d6a28022b33) — [lucillehowefrl](https://sketchfab.com/lucillehowefrl), CC Attribution
* Hyundai Sonata: [«Hyundai Sonata 2024»](https://sketchfab.com/3d-models/hyundai-sonata-2024-e61e68b09a6e4341a9815caab57d4732) — [zapkolenko07](https://sketchfab.com/zapkolenko07), CC Attribution
* Kia K5: [«Kia K5 2025»](https://sketchfab.com/3d-models/kia-k5-2025-1fa025db826442f18db0401757f5695a) — [UZBEK 3D](https://sketchfab.com/Uzbek3D), CC Attribution
* Toyota Camry: [«toyota camry v80»](https://sketchfab.com/3d-models/toyota-camry-v80-98c70e5aa53446728fea4d8f448bbf33) — [sultan](https://sketchfab.com/s122), CC Attribution
* Hyundai Mufasa: [«2023 Hyundai Mufasa»](https://sketchfab.com/3d-models/2023-hyundai-mufasa-fb43aac0ac9c415bbb31a098f90a6538) — [007](https://sketchfab.com/tangwang920), CC Attribution
* Hyundai Tucson: [«2025 Hyundai Tucson Plug- In Hybrid»](https://sketchfab.com/3d-models/2025-hyundai-tucson-plug-in-hybrid-d475600c7ede4ff1ad2c2e7315c869b8) — [007](https://sketchfab.com/tangwang920), CC Attribution
* Kia Sportage: [«2026 Kia Sportage»](https://sketchfab.com/3d-models/2026-kia-sportage-87c6560c7c4e419f92b0b278cdd2a052) — [tonielpro520](https://sketchfab.com/tonielpro520), CC Attribution
* Kia Seltos: [«Kia Seltos 2024»](https://sketchfab.com/3d-models/kia-seltos-2024-00288c40b8b142038ab5e146ccf23621) — [teenlin3](https://sketchfab.com/teenlin3), CC Attribution
* Toyota Land Cruiser Prado: [«toyota prado 2025»](https://sketchfab.com/3d-models/toyota-prado-2025-d314ebc5f7b94f4fb1ee98a207b0ce34) — [sultan](https://sketchfab.com/s122), CC Attribution
* Lexus LX 600: [«LEXUS LX 600»](https://sketchfab.com/3d-models/lexus-lx-600-3780684a306b4549af6a258036d7ab27) — [Es-star kings](https://sketchfab.com/KINGSLEY_king), CC Attribution
* Range Rover: [«Range Rover (L405)»](https://sketchfab.com/3d-models/range-rover-l405-69710b943776432b9f7b9f75842c15ff) — [Sloftm_Carz](https://sketchfab.com/SLBofficial), CC Attribution. Свободной текстурированной модели текущего поколения (L460) нет — показана модель предыдущего поколения L405 (2013–2021), силуэт очень близок.
* ROX 01: свободной 3D-модели нет — процедурная модель по реальным габаритам (`src/three/carBuilder.js`).

Модели скачиваются и сжимаются (meshopt, WebP-текстуры, ≤ 260 тыс. треугольников, 1–6 МБ) скриптом `scripts/fetch-models.mjs` в GitHub Actions (секрет `SKETCHFAB_TOKEN`). Двери, капот, багажник и колёса — отдельные узлы модели, если автор их разделил (K5, Tucson), иначе вырезаются из цельного кузова по контурам из `scripts/models.json`.

## Фото (Wikimedia Commons)

* Hyundai Elantra: [2023_Hyundai_Elantra_Limited_in_Silver,_front_left,_04-04-2026.jpg](https://commons.wikimedia.org/wiki/File:2023_Hyundai_Elantra_Limited_in_Silver,_front_left,_04-04-2026.jpg) — Cutlass, CC0
* Hyundai Sonata: [2024_Hyundai_Sonata_SEL,_front_right.jpg](https://commons.wikimedia.org/wiki/File:2024_Hyundai_Sonata_SEL,_front_right.jpg) — MercurySable99, CC BY-SA 4.0
* Kia K5: [25 Kia K5 GT-Line.jpg](https://commons.wikimedia.org/wiki/File:25_Kia_K5_GT-Line.jpg) — HJUdall, CC0
* Toyota Camry: [Toyota_Camry_AXVH80_2.5_HEV_Platinum_White_Pearl_Mica_05.jpg](https://commons.wikimedia.org/wiki/File:Toyota_Camry_AXVH80_2.5_HEV_Platinum_White_Pearl_Mica_05.jpg) — Ethan Llamas, CC BY-SA 4.0
* Hyundai Mufasa: [HYUNDAI_MUFASA_China_(5).jpg](https://commons.wikimedia.org/wiki/File:HYUNDAI_MUFASA_China_(5).jpg) — Dinkun Chen, CC BY-SA 4.0
* Hyundai Tucson: [Hyundai_Tucson_1.6_T-GDI_PHEV_Prime_(IV)_–_f_05072025.jpg](https://commons.wikimedia.org/wiki/File:Hyundai_Tucson_1.6_T-GDI_PHEV_Prime_(IV)_%E2%80%93_f_05072025.jpg) — © M 93, CC BY-SA 3.0 de
* Kia Sportage: [2025_Kia_Sportage_S_front_only.jpg](https://commons.wikimedia.org/wiki/File:2025_Kia_Sportage_S_front_only.jpg) — LuvsMG481, CC BY-SA 4.0
* Kia Seltos: [Kia_Seltos_SP2_PE_Snow_White_Pearl_(17)_(cropped).jpg](https://commons.wikimedia.org/wiki/File:Kia_Seltos_SP2_PE_Snow_White_Pearl_(17)_(cropped).jpg) — Damian B Oh, CC BY-SA 4.0
* Toyota Land Cruiser Prado: [2024_Toyota_Land_Cruiser_250_VX_in_Platinum_White_Pearl_Mica,_front_left.jpg](https://commons.wikimedia.org/wiki/File:2024_Toyota_Land_Cruiser_250_VX_in_Platinum_White_Pearl_Mica,_front_left.jpg) — Mr.choppers, CC BY-SA 4.0
* Lexus LX 600: [LEXUS LX 600 (J310) China (3) (cropped).jpg](https://commons.wikimedia.org/wiki/File:LEXUS_LX_600_(J310)_China_(3)_(cropped).jpg) — Dinkun Chen, CC BY-SA 4.0
* Range Rover: [2022_Land_Rover_Range_Rover_SE_P440e_AWD_Automatic_3.0_Front.jpg](https://commons.wikimedia.org/wiki/File:2022_Land_Rover_Range_Rover_SE_P440e_AWD_Automatic_3.0_Front.jpg) — Vauxford, CC BY-SA 4.0
* ROX 01: [Rox_01_001.jpg](https://commons.wikimedia.org/wiki/File:Rox_01_001.jpg) — JustAnotherCarDesigner, CC0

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
| 3D | three.js, процедурные модели (`src/three/carBuilder.js`): гладкий кузов «натягивается» на поперечные сечения по реальным габаритам каждой машины (длина, ширина, высота, база, клиренс), лакокрасочный материал с clearcoat, тонированные стёкла, диски со спицами, салон. 0 КБ на загрузку моделей |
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

* 3D-модели — обобщённые по типу кузова (седан / кроссовер / внедорожник) с реальными габаритами и цветом, а не точные копии дизайна каждой машины: свободных (CC0/CC-BY) точных 3D-моделей этих автомобилей нет — они продаются коммерчески (Hum3D, TurboSquid и т.п.). Чтобы подставить настоящие GLB (например, купленные или свои), достаточно заменить `buildCar()` на загрузку через `GLTFLoader` и привязать двери/капот к узлам модели.
* Фокусное расстояние камеры телефона берётся типовым (≈ 65° по длинной стороне), без калибровки — на глаз модель стоит на коде устойчиво.
* Модель держится над QR, пока код в кадре; кнопка **📌 Закрепить** фиксирует её на экране, чтобы спокойно крутить пальцем.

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

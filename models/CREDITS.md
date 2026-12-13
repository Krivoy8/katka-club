# Модели и лицензии

Все 3D-модели в hero-сцене — **CC0 / Public Domain**, свободны для личного и
коммерческого использования. Модели Valve из CS не использовались.

## Оружие и взрывчатка

- Пак **«CC0 Guns & Explosives Pack»** от [3dmodelscc0](https://3dmodelscc0.itch.io/free-cc0-guns-explosives-pack)
  (лицензия CC0 1.0). GLB-версия и починка материалов:
  [BoQsc/cc0-guns-explosives-pack-glb](https://github.com/BoQsc/cc0-guns-explosives-pack-glb) (CC0).
  - `ak47.glb` — АК-47
  - `sniper.glb` — снайперская винтовка (AWP)
  - `c4.glb` — C4 (бомба)
  - `frag.glb` — осколочная граната (HE)
  - `smoke.glb` — дымовая граната

## Нож

- `m9_knife.glb` — M9 bayonet, **PBR Props** через [3D Valley](https://3dvalley.com) (CC0).

## Оптимизация

Модели прогнаны через [`gltf-transform`](https://gltf-transform.dev) (MIT):
квантизация геометрии, текстуры уменьшены и сжаты в WebP. Итог: ~0.9 МБ на шесть моделей.

## Движок

- [three.js](https://threejs.org) r147 (MIT) и `GLTFLoader` — лежат в `../vendor/`.

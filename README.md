# RedimensionAI

App en Next.js para redimensionar imágenes a los formatos de cada red social y leer el texto de las imágenes con OCR (tesseract.js).

## Cuaderno de estudio con video

En `/estudio/index.html` hay un cuaderno de estudio parecido a NotebookLM: el video a un lado y, al otro, resumen, puntos clave con minuto, glosario, preguntas, transcripción sincronizada en español e inglés, subtítulos descargables en `.vtt`, notas por minuto e imágenes unidas al minuto del video. Al agregar una imagen, el cuaderno lee su texto (OCR con tesseract.js, en español e inglés, dentro del navegador) y lo puedes copiar o pasar a tus notas; el texto sale en «Exportar JSON» dentro de `imagenes[].transformacion`. El divisor se arrastra para redimensionar el video y el panel.

- **Ejemplo público:** `public/estudio/estudio.json` trae contenido de ejemplo para probarlo.
- **Tu material:** pon tu `mi-estudio.json` y tus videos en `public/estudio/`. La página carga `mi-estudio.json` primero, y git ignora ese archivo y los videos, así que no se suben al repositorio. También puedes usar «Cargar JSON» y «Cargar video» en la página.
- **Formato del JSON:** `titulo`, `videos[]` (con `id`, `archivo`, `titulo`, `resumen`, `puntos_clave`, `glosario`, `preguntas`, `transcripcion` con `inicio`, `fin`, `es`, `en`) y `temas[]` opcionales.
- Notas, respuestas e imágenes se guardan en el navegador (localStorage e IndexedDB) y salen en «Exportar JSON».

## Desarrollo

```bash
bun install
bun dev
```

Abre http://localhost:3000 y, para el cuaderno, http://localhost:3000/estudio/index.html.

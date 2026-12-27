# Antigravity Aura · RedimensionAI

Redimensiona capturas técnicas para redes sociales (TikTok/Reels 9:16, Post 1:1, LinkedIn 1.91:1, X 16:9) con borde "Aura", y detecta conceptos técnicos por OCR (Tesseract, eng+spa). Todo se procesa en el navegador.

## Uso

1. Arrastra o selecciona una imagen (JPG/PNG/WebP, máx. 10 MB).
2. Elige el destino. Haz clic en la imagen original para mover el punto focal del recorte.
3. Mira el aviso de **calidad**: formato, resolución y nitidez de la imagen para el destino elegido.
4. Edita si quieres: girar, voltear, zoom, brillo, contraste, saturación, texto, marca (ojos rojos u ola, con posición, tamaño y opacidad) y borde Aura.
5. Pulsa **Exportar** para descargar el JPG.

### Memes del palacio de la memoria

1. **Añadir memes**: tus imágenes quedan guardadas como plantillas en ese navegador.
2. Los conceptos salen del OCR de tus capturas o de un **JSON de estudio** (`{termino, definicion}` o `{titulo, texto: [...]}`, a cualquier nivel).
3. Pulsa un concepto: se combina con una plantilla al azar. Cada clic da otra idea y el texto se puede editar.

Conectar una wallet es opcional: se detecta cualquiera compatible con EIP-6963 (MetaMask, Brave, Phantom, Coinbase…).

Para cambiar el logo, sustituye `public/hexagono.png`. Las plantillas están en `public/memes` (lista `BUILTIN` de `MemePanel.tsx`) y las marcas en `public/marcas` (lista `MARKS` de `ImageResizer.tsx`).

## Desarrollo

```bash
bun install
bun dev      # http://localhost:3000
bun run build
bun run test
```

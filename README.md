# Antigravity Aura · RedimensionAI

Redimensiona capturas técnicas para redes sociales (TikTok/Reels 9:16, Post 1:1, LinkedIn 1.91:1, X 16:9) con borde "Aura", y detecta conceptos técnicos por OCR (Tesseract, eng+spa). Las imágenes se procesan en el navegador y no salen de él.

## Uso

1. Arrastra o selecciona una imagen (JPG/PNG/WebP, máx. 10 MB).
2. Elige el destino. La app ordena los cuatro según la forma y la resolución de la imagen, y **Usar** aplica cada uno recortado o con la imagen completa. Haz clic en la imagen original para mover el punto focal del recorte.
3. Mira el aviso de **calidad**: formato, resolución y nitidez de la imagen para el destino elegido.
4. Edita si quieres: girar, voltear, zoom, brillo, contraste, saturación, texto, marca (ojos rojos u ola, con posición, tamaño y opacidad) y borde Aura.
5. Pulsa **Exportar** para descargar el JPG.

### Sugerencias con IA

**Sugerir textos con IA**, en *Editar imagen*, propone ideas para el texto de arriba y el de abajo. Si ya escribiste uno, solo completa el otro. Se envían a la IA los textos, el concepto y el nombre de la plantilla; nunca la imagen.

Se activa con variables de entorno del servidor:

| Variable | Valor |
| --- | --- |
| `AI_API_KEY` | Clave del servicio. Sin ella, el botón avisa de que no está activado |
| `AI_BASE_URL` | Opcional. Por defecto, Vercel AI Gateway. Sirve cualquier API compatible con el chat de OpenAI |
| `AI_MODEL` | Opcional. Por defecto, `openai/gpt-4.1-mini` |

Cada dirección puede pedir 10 veces por minuto. Pon también un presupuesto a la clave.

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

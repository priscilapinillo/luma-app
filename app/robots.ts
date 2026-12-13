// Para los buscadores: todo lo público se puede leer, como hasta ahora, y acá está el mapa del sitio.
import type { MetadataRoute } from 'next'
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/' }, sitemap: 'https://lumaapp.lat/sitemap.xml' }
}

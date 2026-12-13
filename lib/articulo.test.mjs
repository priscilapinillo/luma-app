import test from 'node:test'
import assert from 'node:assert/strict'
import { limpiarArticulo as L, linkSeguro, textoDe, minutosLectura, resumenAuto, slugDe, slugLibre, faltaParaPublicar, datosArticulo, conLinksSeguros, MAX_HTML_ARTICULO } from './articulo.ts'

test('lo que escribe la terapeuta queda igual', () => {
  const ok = '<h2>Luna nueva</h2><p>Hola <strong>vos</strong> y <em>yo</em>.</p><ul><li>uno</li><li>dos</li></ul><ol><li>a</li></ol><blockquote>cita</blockquote><h3>Fin</h3><p><a href="https://ejemplo.com/a?b=1&amp;c=2">link</a></p>'
  assert.equal(L(ok), ok); assert.equal(L(L(ok)), L(ok))
})

test('código malicioso: no sale nada que se pueda ejecutar', () => {
  const malos = [
    '<script>alert(1)</script><p>hola</p>', '<p onclick="alert(1)">hola</p>', '<img src=x onerror=alert(1)><p>hola</p>', '<iframe src="https://x.com"></iframe>hola',
    '<svg onload=alert(1)><circle/></svg>hola', '<a href="javascript:alert(1)">hola</a>', '<a href="java\nscript:alert(1)">hola</a>', '<a href="&#106;avascript:alert(1)">hola</a>',
    '<a href=" data:text/html,<script>alert(1)</script>">hola</a>', '<p style="background:url(javascript:alert(1))">hola</p>', '<scr<script>ipt>alert(1)</scr</script>ipt>hola',
    '<p title="><script>alert(1)</script>">hola</p>', '<!--><script>alert(1)</script>-->hola', '<math><mtext><style><img src=x onerror=alert(1)></style></mtext></math>hola',
    '<p>hola</p><script>alert(1)', '<style>body{display:none}</style>hola', '<a href="https://x.com" onmouseover="alert(1)">hola</a>', '<a href=\'https://x.com/"onmouseover="alert(1)\'>hola</a>',
    '<form action="https://x.com"><input name=clave><button>x</button></form>hola', '<p/onclick=alert(1)>hola', '<template><script>alert(1)</script></template>hola', '<noscript><p title="</noscript><img src=x onerror=alert(1)>">hola',
  ]
  for (const m of malos) for (const vacios of [false, true]) {
    const r = L(m, { vacios })
    // solo etiquetas permitidas, sin atributos, salvo un href http(s)/mailto/tel sin comillas adentro
    const sinPermitidas = r.replace(/<\/?(p|h2|h3|ul|ol|li|blockquote|strong|em|br|a)>/g, '').replace(/<a href="(https?:|mailto:|tel:)[^"<>]*">/g, '')
    assert.ok(!/[<>]/.test(sinPermitidas), `${m}  →  ${r}`)
    assert.equal(L(r, { vacios }), r, 'limpiar dos veces da lo mismo: ' + m)
  }
  assert.equal(L('<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>'), '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>')
})

test('mil mezclas al azar: siempre sale bien cerrado y permitido', () => {
  const partes = ['<p>', '</p>', '<b>', '</b>', '<i>', '<ul>', '<li>', '</li>', '</ul>', '<ol>', '<a href="https://a.b/c">', '<a href="javascript:x">', '</a>', 'hola', ' ', '<', '>', '"', '<br>', '<div>', '</div>', '<blockquote>', '</blockquote>', '<h1>', '</h1>', '<script>', '</script>', '<!--', '-->', '&lt;', '&#60;', '<span style="font-weight:700">', '</span>', "<p x='", '&', '<img onerror=x>']
  let n = 7; const azar = () => (n = (n * 16807) % 2147483647) / 2147483647
  for (let k = 0; k < 1000; k++) {
    const h = Array.from({ length: 25 }, () => partes[Math.floor(azar() * partes.length)]).join('')
    const r = L(h), pila = []
    for (const m of r.matchAll(/<(\/?)([a-z0-9]+)( href="(?:https?:|mailto:|tel:)[^"<>]*")?>/g)) {
      if (m[2] === 'br') continue
      if (m[1]) assert.equal(pila.pop(), m[2], h + ' → ' + r); else pila.push(m[2])
    }
    assert.equal(pila.length, 0, h + ' → ' + r)
    assert.ok(!/[<>]/.test(r.replace(/<\/?(p|h2|h3|ul|ol|li|blockquote|strong|em|br|a)( href="[^"<>]*")?>/g, '')), h + ' → ' + r)
    const junto = x => x.replace(/ +/g, ' ')
    assert.equal(junto(L(r)), junto(r), h)
  }
})

test('pegado desde Google Docs y Word', () => {
  assert.equal(L('<b style="font-weight:normal" id="docs-x"><p><span style="font-weight:700">Hola</span><span> mundo</span></p></b>'), '<p><strong>Hola</strong> mundo</p>')
  assert.equal(L('<h1>Grande</h1><h5>Chico</h5><div>a</div><div>b</div>'), '<h2>Grande</h2><h3>Chico</h3><p>a</p><p>b</p>')
  assert.equal(L('<ul><li><p>uno</p></li><li>dos<ul><li>tres</li></ul></li></ul>'), '<ul><li>uno</li><li>dos</li><li>tres</li></ul>')
  assert.equal(L('<blockquote><p>a</p><p>b</p></blockquote>'), '<blockquote>a<br>b</blockquote>')
  assert.equal(L('suelto <b>negro</b>'), '<p>suelto <strong>negro</strong></p>')
  assert.equal(L('3 < 5 y 7 > 2'), '<p>3 &lt; 5 y 7 &gt; 2</p>')
})

test('vacío, raro o enorme', () => {
  for (const x of [null, undefined, 5, {}, [], '', '<p><br></p>', '   ']) assert.equal(L(x), '')
  assert.equal(L('<p>a</p><p><br></p><p>b</p>', { vacios: true }), '<p>a</p><p><br></p><p>b</p>')
  assert.equal(L('<p>a</p><p><br></p><p>b</p>'), '<p>a</p><p>b</p>')
  const t0 = Date.now(); L('<p>'.repeat(90000)); L('<a '.repeat(90000)); L('"<b'.repeat(90000)); assert.ok(Date.now() - t0 < 4000, 'no se cuelga: ' + (Date.now() - t0))
  assert.ok(L('<p>' + 'a'.repeat(MAX_HTML_ARTICULO * 2)).length <= MAX_HTML_ARTICULO + 10)
  assert.deepEqual(datosArticulo(null), { titulo: '', resumen: '', portada: '', html: '' })
  assert.equal(datosArticulo({ portada: 'http://x.com/a.jpg' }).portada, ''); assert.equal(datosArticulo({ titulo: 'x'.repeat(500) }).titulo.length, 110)
})

test('links', () => {
  assert.equal(linkSeguro('instagram.com/luma'), 'https://instagram.com/luma'); assert.equal(linkSeguro('hola@luma.com'), 'mailto:hola@luma.com')
  for (const x of ['javascript:alert(1)', ' JaVaScRiPt:alert(1)', 'data:text/html,x', 'vbscript:x', 'hola', '', null, '//x.com', 'file:///c:/x']) assert.equal(linkSeguro(x), '', String(x))
  assert.equal(conLinksSeguros('<a href="https://x.com/">x</a>'), '<a target="_blank" rel="noopener noreferrer nofollow" href="https://x.com/">x</a>')
})

test('dirección del artículo, resumen y tiempo de lectura', () => {
  assert.equal(slugDe('¿Qué es el Reiki? Guía rápida'), 'que-es-el-reiki-guia-rapida'); assert.equal(slugDe('✨🌙'), 'articulo')
  assert.ok(slugDe('palabra '.repeat(40)).length <= 60 && !slugDe('palabra '.repeat(40)).endsWith('-'))
  assert.equal(slugLibre('Luna', ['luna', 'luna-2']), 'luna-3')
  const largo = resumenAuto('una frase con varias palabras '.repeat(20)); assert.ok([...largo].length <= 160 && largo.endsWith('…'))
  assert.equal(minutosLectura(''), 1); assert.equal(minutosLectura('hola '.repeat(1000)), 5)
  assert.equal(textoDe('<p>a &amp; b</p><p>c</p>'), 'a & b c')
  assert.equal(faltaParaPublicar(datosArticulo({ titulo: ' ', html: '<p>x</p>' })), 'titulo'); assert.equal(faltaParaPublicar(datosArticulo({ titulo: 'x', html: '<p><br></p>' })), 'texto')
  assert.equal(faltaParaPublicar(datosArticulo({ titulo: 'x', html: '<p>hola</p>' })), '')
})

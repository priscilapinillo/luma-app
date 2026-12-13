// Artículo que no existe, se despublicó, o su autora ya no tiene Premium: se explica sin dar detalles de la cuenta.
export default function NoDisponible() {
  return (
    <main style={{ minHeight: '100dvh', display: 'grid', placeContent: 'center', gap: 10, padding: 24, textAlign: 'center', background: '#F4F1EC', color: '#27344A', fontFamily: 'Inter, system-ui, sans-serif' }}>
      <h1 style={{ font: "700 30px/1.15 'Cormorant Garamond', Georgia, serif", margin: 0 }}>Este contenido no está disponible</h1>
      <p style={{ margin: 0, fontSize: 15.5, lineHeight: 1.6, maxWidth: 360 }}>Puede que el link haya cambiado o que su autora lo haya sacado por un tiempo.</p>
    </main>
  )
}

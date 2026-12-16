interface FaqItem {
  id: string;
  pregunta: string;
  respuesta: string;
}

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'formato',
    pregunta: '¿Qué archivo o foto necesito enviar para mi diseño?',
    respuesta:
      'Podés mandarnos una imagen en PNG, JPG, PDF, archivo de Canva, Illustrator o simplemente una foto desde el celular. Si no está en buena resolución o no tenés el diseño armado, lo preparamos juntos sin cargo adicional.',
  },
  {
    id: 'muestra',
    pregunta: '¿Puedo ver cómo queda antes de que lo impriman?',
    respuesta:
      'Sí, siempre. Una vez que enviás tu pedido por WhatsApp, te mandamos una muestra digital (mockup) de tu producto terminado. Recién cuando nos das el OK pasamos a estampar.',
  },
  {
    id: 'durabilidad',
    pregunta: '¿Se borra o destiñe con los lavados o el microondas?',
    respuesta:
      'No. La sublimación funde la tinta directamente dentro del polímero o la tela, no queda como un sticker encima. Las tazas son aptas microondas y las prendas se pueden lavar en lavarropas (agua fría y del revés para mayor vida útil).',
  },
  {
    id: 'demora',
    pregunta: '¿Cuánto tarda la producción y cómo son los envíos?',
    respuesta:
      'Pedidos minoristas están listos en 48 hs hábiles una vez aprobada la muestra. Para pedidos mayoristas (+20 unidades) coordinamos fecha exacta según cantidad (usualmente 4 a 6 días). Podés retirar por CABA o recibir por Correo Argentino / motomensajería.',
  },
  {
    id: 'mayorista',
    pregunta: '¿Hacen descuentos por cantidad y Factura A o B?',
    respuesta:
      'Sí. Tenés 15% OFF llevando 10 o más unidades, 25% OFF desde 30 unidades y 30% OFF desde 100 unidades (pueden ser productos combinados en tu carrito). Emitimos Factura A o B para empresas e instituciones.',
  },
  {
    id: 'pagos',
    pregunta: '¿Qué medios de pago aceptan?',
    respuesta:
      'Aceptamos transferencia bancaria, efectivo al retirar y tarjetas o links de Mercado Pago. Consultanos por promociones y descuentos vigentes al coordinar tu pedido.',
  },
];

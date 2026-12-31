interface OrderStep {
  number: string;
  title: string;
  desc: string;
}

export const ORDER_STEPS: OrderStep[] = [
  {
    number: '01',
    title: 'Elegí tus productos',
    desc: 'Sumá al carrito las tazas, prendas o accesorios que quieras personalizar, desde 1 unidad o combinados por mayor.',
  },
  {
    number: '02',
    title: 'Aprobá la muestra digital',
    desc: 'Nos enviás tu foto, logo o idea por WhatsApp y te devolvemos un montaje digital sin cargo antes de imprimir.',
  },
  {
    number: '03',
    title: 'Imprimimos en 48 hs',
    desc: 'Con tu confirmación estampamos con tintas HD, controlamos cada pieza y coordinamos el retiro o envío a todo el país.',
  },
];

export const ACCEPTED_FORMATS = [
  'PNG',
  'JPG',
  'PDF',
  'Canva',
  'Illustrator',
];

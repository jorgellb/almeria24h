// Fase 7 del plan SEO (18-dic): el texto alternativo de las fotos de las noticias.
// Uso: node --test scripts/probar-seo-alt.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const salida = new URL('../node_modules/.cache/probar-seo/alt.mjs', import.meta.url);
await build({
  entryPoints: [new URL('../src/lib/seo/alt.ts', import.meta.url).pathname],
  outfile: salida.pathname,
  bundle: true,
  format: 'esm',
  platform: 'node',
  logLevel: 'silent',
});
const { altDePie, altDeFotoPrincipal, altUtil, conAltDesdeElPie } = await import(`${salida.href}?${Date.now()}`);

test('el pie sin el crédito, al final o delante', () => {
  assert.equal(altDePie('Imagen de la playa vallada en Vera. Foto de Ian Barry.'), 'Imagen de la playa vallada en Vera.');
  assert.equal(altDePie('Vista del puerto pesquero de Garrucha (Foto: Rodrigo Valero)'), 'Vista del puerto pesquero de Garrucha');
  assert.equal(altDePie('Foto: Rodrigo Valero. Los alumnos del IES El Jaroso en la puerta del centro.'), 'Los alumnos del IES El Jaroso en la puerta del centro.');
  assert.equal(altDePie('El alcalde, durante la visita a las obras. Imagen cedida'), 'El alcalde, durante la visita a las obras.');
  assert.equal(altDePie('Vecinos en la plaza del Ayuntamiento | Fuente: Diputación de Almería'), 'Vecinos en la plaza del Ayuntamiento');
  // «Foto de familia» describe la foto: se queda.
  assert.equal(altDePie('Foto de familia de la firma de los convenios de regadío'), 'Foto de familia de la firma de los convenios de regadío');
  // Solo crédito, demasiado corto o un nombre de fichero: nada.
  assert.equal(altDePie('Foto: Archivo'), null);
  assert.equal(altDePie('Cedida'), null);
  assert.equal(altDePie('IMG_20250312_1045'), null);
  assert.equal(altDePie(''), null);
  assert.equal(altDePie(null), null);
});

test('un pie largo se queda en la primera frase y en 150 caracteres', () => {
  assert.equal(altDePie('Un bombero ante el incendio de la nave. Los daños superan el millón de euros.'), 'Un bombero ante el incendio de la nave.');
  const largo = altDePie(`${'Una larga descripción de la escena con muchos detalles '.repeat(5)}final`);
  assert.ok(largo.length <= 151 && largo.endsWith('…'), largo);
});

test('foto principal: el de la noticia, el de Medios, el pie y el titular, por ese orden', () => {
  const titular = 'Fallece el veratense Mateo Silvente';
  assert.equal(altDeFotoPrincipal({ porNoticia: 'Retrato de Mateo Silvente con traje oscuro', guardado: 'Otro', titular }), 'Retrato de Mateo Silvente con traje oscuro');
  assert.equal(altDeFotoPrincipal({ guardado: 'Mateo Silvente en el Ayuntamiento', pie: 'Pie', titular }), 'Mateo Silvente en el Ayuntamiento');
  // Un nombre de fichero no es un ALT.
  assert.equal(altDeFotoPrincipal({ guardado: 'IMG_2345.jpg', pie: 'Mateo Silvente en el pleno de Vera. Foto: Archivo', titular }), 'Mateo Silvente en el pleno de Vera.');
  assert.equal(altDeFotoPrincipal({ titular }), titular);
  assert.equal(altUtil('WhatsApp Image 2025-01-01'), false);
  assert.equal(altUtil('Una plaza con palmeras'), true);
});

test('fotos del texto: sin ALT y con pie, el pie sin crédito; lo demás igual', () => {
  const figura = '<figure class="wp-block-image"><img src="/foto/1600/2026/12/a.jpg" alt=""><figcaption>Los regantes, en la balsa de Cuevas. Foto: CHS</figcaption></figure>';
  assert.equal(
    conAltDesdeElPie(figura),
    '<figure class="wp-block-image"><img alt="Los regantes, en la balsa de Cuevas." src="/foto/1600/2026/12/a.jpg"><figcaption>Los regantes, en la balsa de Cuevas. Foto: CHS</figcaption></figure>'
  );
  // Sin atributo alt también.
  assert.match(conAltDesdeElPie('<figure><img src="x.jpg"><figcaption>El puerto de Garrucha al amanecer</figcaption></figure>'), /<img alt="El puerto de Garrucha al amanecer" src="x.jpg">/);
  // Un ALT bueno no se toca; uno que es un fichero, sí.
  const buena = '<figure><img src="x.jpg" alt="Una barca varada"><figcaption>El puerto de Garrucha al amanecer</figcaption></figure>';
  assert.equal(conAltDesdeElPie(buena), buena);
  assert.match(conAltDesdeElPie('<figure><img alt="DSC_0042" src="x.jpg"><figcaption>El puerto de Garrucha al amanecer</figcaption></figure>'), /alt="El puerto de Garrucha al amanecer"/);
  // Sin pie, o fuera de una figura: igual.
  const sinPie = '<figure><img src="x.jpg" alt=""></figure><p><img src="y.jpg" alt=""></p>';
  assert.equal(conAltDesdeElPie(sinPie), sinPie);
  // Las comillas del pie se escapan en el atributo.
  assert.match(conAltDesdeElPie('<figure><img src="x.jpg"><figcaption>La pancarta dice "Salvemos Baria" frente al Ayuntamiento</figcaption></figure>'), /alt="La pancarta dice &quot;Salvemos Baria&quot; frente al Ayuntamiento"/);
});

# Éxodo · Demo local de cuotas

Aplicación en React y TypeScript, con servidor Node local y persistencia en archivos. Requiere Node 24. Desde esta carpeta:

    npm ci
    npm run build

Antes de iniciar, colocá los datos autorizados en seed.json. Para abrir una instancia vacía en Windows, ejecutá `Copy-Item seed.example.json seed.json` si todavía no existe seed.json. El archivo de ejemplo define la estructura del curso y deja vacíos el padrón y los datos de transferencia.

    npm start

Abrí el portal en http://127.0.0.1:3148. La terminal muestra el enlace privado al panel con el acceso de esta instalación. Si la ejecución carece de terminal interactiva, el enlace queda en .runtime/panel-url.txt.

## Recorrido

1. En **Cuotas**, abrí la ficha de un alumno con una cuota vencida y copiá el enlace familiar.
2. Desde ese enlace, consultá el importe y registrá una transferencia parcial con un comprobante de prueba y una referencia única. El importe queda en revisión.
3. En **Comprobantes**, confirmá el pago y comprobá que se actualiza el saldo. Podés informar el resto desde la ficha o registrarlo en el panel.
4. En **Configuración**, cambiá el valor de cuota, el recargo fijo en pesos, su frecuencia o los vencimientos. **Fuentes** presenta las dos transcripciones, las notas de lectura y los seis originales.

El plan de referencia es $125.000 de contado o cinco cuotas de $27.500. El ejemplo parte de un recargo fijo de $8.250 una vez, vencimientos el 25 de cada mes y el 30/11/2026 como fecha de corte. Las fechas son supuestos de la demo. El recargo empieza el día posterior al vencimiento y usa la fecha declarada de transferencia una vez que el equipo confirma el pago. Las frecuencias diaria, semanal y mensual repiten el monto mientras quede saldo.

El servidor entrega el padrón, las transcripciones y los seis originales sólo al panel del equipo. El enlace familiar abre una ficha individual. Los datos de origen y los cambios están en seed.json, source-images y .runtime, fuera de los archivos web y excluidos de Git. Como los datos son reales, la demo se ejecuta sólo en la computadora local. El alias corresponde al flyer. Para probar, usá un comprobante de ejemplo y evitá transferir dinero. Mercado Pago queda para una implementación posterior.

La carga inicial procede de las dos fotos de la planilla y del flyer suministrados en la conversación. Las cuotas con importes por verificar quedan identificadas y fuera del saldo exigible hasta su revisión. La portada utiliza los rubros informados por Éxodo. El número de WhatsApp de la empresa se ve truncado en las capturas y no se tomó el teléfono del curso como contacto comercial.

## Verificación

- npm run build compila el frontend y verifica TypeScript.
- npm test prueba las reglas de recargo y el circuito local de comprobantes con datos de prueba y estado temporal. Puede ejecutarse desde un clon limpio.

# exodo
# exodo

<!--
Título: descripción breve del cambio (#AIDA-XXXX)
Rama base: develop
-->

Tamaño: indica cuántos ficheros y qué partes toca el PR, y el orden de lectura recomendado para revisarlo.

## Resumen

Qué cambia y por qué. Si hay una decisión de diseño relevante, explícala aquí.

Fuera de alcance a propósito: qué se ha dejado sin hacer y por qué.

## Evidencia

- **Antes:** comportamiento o estado previo.
- **Después:** comportamiento o estado actual.
- **Validación:** comandos ejecutados y resultado (tests, tipos, build, lint). Indica lo que no has podido comprobar.
- **Cómo probarlo:** ruta o pantalla, acción y resultado esperado.

## Riesgo de merge

**Puerta:** de un solo sentido (difícil de revertir) o de doble sentido (se revierte sin coste).

**Radio de impacto:** bajo, medio o alto, y qué se ve afectado si algo falla.

## Notas para revisión

- Ficheros generados o mecánicos que se pueden saltar (código generado, traducciones, lockfiles...).
- Cambios necesarios en otros repositorios (por ejemplo `aida-core`).
- Deuda o seguimiento pendiente.

# ESB Networks smart meter

Curva de carga de 30 min de los contadores inteligentes irlandeses de ESB Networks.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **ESB Networks smart meter** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Solo Irlanda, acceso en la nube. Abra la pestaña **Configuración** y rellene:

- el **MPRN**: el número de punto de suministro de 11 dígitos impreso en su factura;
- el **correo** y la **contraseña** de su [cuenta ESB Networks](https://myaccount.esbnetworks.ie), donde está registrado su contador inteligente;
- el **intervalo de actualización** (6 horas por defecto: ESB publica las lecturas con retraso);
- opcionalmente un **umbral de consumo alto** en kWh por media hora (0 = desactivado).

**Probar la conexión** comprueba la cuenta. Gladys guarda la contraseña y nunca se escribe en los registros.

## Uso

La integración crea un dispositivo para su contador, con dos características: el consumo de cada 30 minutos (kWh) y el consumo diario (kWh). Las lecturas se publican con su fecha real, así que los gráficos del historial son correctos aunque ESB las entregue con retraso. Añada el dispositivo a sus paneles y vistas de energía.

## Escenas y paneles

- **Disparadores**: _Nuevas lecturas del contador_ (variables: número de lecturas, energía, hora de la última) y _Consumo alto_ (una media hora por encima de su umbral).
- **Acción**: _Actualizar las lecturas del contador_ (salidas: lecturas nuevas, última media hora, total del día). No activa ningún disparador.
- **Widget** _Contador inteligente_: última media hora, total de hoy, estado de la sincronización y un botón de actualizar.

## Ayuda

ESB Networks no tiene API pública: la integración inicia sesión en su cuenta de cliente como un navegador y descarga su archivo de media hora. Si ESB cambia su portal, el inicio de sesión puede fallar hasta que se actualice la integración. ¿Una pregunta o un problema? Pregunte en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/gboulvin/gladys-esb-networks-smart-meter/issues).

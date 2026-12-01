# ESB Networks smart meter

30-minute load curve of Irish ESB Networks smart meters.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **ESB Networks smart meter** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Ireland only, cloud access. Open the **Configuration** tab and fill in:

- **MPRN**: the 11-digit meter point number printed on your bill;
- **E-mail** and **Password** of your [ESB Networks account](https://myaccount.esbnetworks.ie), with your smart meter registered on it;
- the **refresh interval** (6 hours by default: ESB publishes the readings with a delay);
- optionally a **high consumption threshold** in kWh per half-hour (0 = off).

Use **Test the connection** to check the account. The password is stored by Gladys and never written to the logs.

## Usage

The integration creates one device for your meter, with two features: the consumption of each 30 minutes (kWh) and the daily consumption (kWh). Readings are published with their real date, so the history charts are correct even though ESB delivers them late. Add the device to your dashboards and energy views.

## Scenes and dashboards

- **Triggers**: _New meter readings_ (variables: number of readings, energy, time of the last one) and _High consumption_ (a half-hour above your threshold).
- **Action**: _Refresh the meter readings_ (outputs: new readings, last half-hour, day total). It fires no trigger.
- **Widget** _Smart meter_: last half-hour, today's total, sync state and a refresh button.

## Help

ESB Networks has no public API: the integration signs in to your customer account like a browser and downloads your half-hourly file. If ESB changes its portal, the sign-in can fail until the integration is updated. A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/gboulvin/gladys-esb-networks-smart-meter/issues).

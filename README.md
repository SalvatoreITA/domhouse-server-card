# 🖥️ DomHouse Server Card

[![hacs_badge](https://img.shields.io/badge/HACS-Custom-orange.svg)](https://github.com/hacs/integration)
[![version](https://img.shields.io/badge/version-v2.4.1-blue.svg)](https://github.com/SalvatoreITA/domhouse-server-card/releases)
[![license](https://img.shields.io/badge/license-MIT-yellow.svg)](LICENSE)
[![maintainer](https://img.shields.io/badge/maintainer-Salvatore_Lentini_--_DomHouse.it-green.svg)](https://www.domhouse.it)

## 📖 Descrizione

Card Lovelace per il custom component **[Centro Controllo Server](https://github.com/SalvatoreITA/Centro-Controllo-Server)**: Home Assistant e tutti i tuoi server in una card compatta.

![Anteprima della card](images/preview.png)

## ✨ Caratteristiche

- **Temperatura** a mezzaluna, con la tacca della soglia.
- **CPU, RAM e disco** a segmenti, che cambiano colore vicino e oltre la soglia. RAM e disco anche in GB o TB.
- **Badge** con allarmi o aggiornamenti: toccando gli allarmi vedi quali sono e perché.
- **Più server**: passi da uno all'altro con un tocco.
- **Pulsanti che aprono un pannello alla volta**: Energia e costi, In arrivo, Aggiornamenti, Azioni e Impostazioni.
- **Conferma** prima di backup, riavvii e azzeramenti.
- **Si configura da sola**: trova tutte le entità, anche se le hai rinominate.
- **Editor grafico**, senza scrivere YAML.
- **Tema chiaro e scuro**: usa i colori del tuo tema.
- **Nessuna dipendenza**: non servono altre card.

## 📋 Requisiti

Serve il custom component **[Centro Controllo Server](https://github.com/SalvatoreITA/Centro-Controllo-Server)** **3.3.0** o successivo.

## 📦 Installazione

### Opzione A — HACS (consigliata)

1. In HACS apri il menu **⋮ → Repository personalizzati**.
2. Incolla `https://github.com/SalvatoreITA/domhouse-server-card`, tipo **Dashboard**, poi **Aggiungi**.
3. Cerca **DomHouse Server Card** e scaricala.
4. Ricarica la pagina del browser (**Ctrl + F5**).

### Opzione B — Manuale

1. Copia `domhouse-server-card.js` nella cartella `config/www/`.
2. Vai in **Impostazioni → Plance → ⋮ → Risorse** e aggiungi:
   - URL: `/local/domhouse-server-card.js?v=2.4.1`
   - Tipo: **Modulo JavaScript**
3. Ricarica la pagina del browser (**Ctrl + F5**).

> ℹ️ Se non vedi la voce **Risorse**, attiva la **Modalità avanzata** nel tuo profilo utente.

## ⚙️ Configurazione

Modifica la plancia → **Aggiungi scheda** → cerca **DomHouse Server Card**. Non serve altro.

In YAML:

```yaml
type: custom:domhouse-server-card
titolo: Centro Server
server: Proxmox
```

| Opzione | Obbligatoria | Default | Descrizione |
| ----- | ----- | ----- | ----- |
| `titolo` | No | nome dell'integrazione | Titolo della card. |
| `server` | No | primo in ordine alfabetico | Server selezionato all'apertura. |
| `colore` | No | colore del tema | Colore principale, es. `"#12a6a0"`. |
| `nascondi_ha` | No | `false` | Nasconde la parte di Home Assistant. |

## 🔧 Problemi comuni

- **"Custom element doesn't exist"**: la risorsa non è caricata. Ricarica con **Ctrl + F5** e controlla che sia presente in **Risorse**.
- **"Nessuna entità di Centro Controllo Server trovata"**: installa e configura prima il custom component.
- **Mancano i GB di RAM o disco**: aggiungi i sensori usato e libero da **Configura → Modifica server**.
- **Vedo ancora la versione vecchia dopo un aggiornamento**: svuota la cache del browser o dell'app. Con l'installazione manuale cambia anche il numero dopo `?v=`.

## ☕ Supporta il Progetto

Ogni piccolo supporto fa un'enorme differenza: mi aiuta a mantenere vivo l'entusiasmo e mi stimola a creare e condividere nuove soluzioni per la community. Grazie di cuore per il tuo aiuto! 🚀

[![ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/salvatore_dh)

## 📄 Licenza

Distribuita con licenza [MIT](LICENSE).

## ❤️ Crediti
Sviluppato da [Salvatore Lentini - DomHouse.it](https://www.domhouse.it)

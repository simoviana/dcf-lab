# AGENTS.md — DCF & Reverse DCF Lab

Architettura, specifiche matematiche obbligatorie e contratti condivisi per le 4 tracce parallele dello swarm.

## Stack Tecnologico
- React 19 + Vite + Tailwind CSS v4 (`@tailwindcss/vite`)
- Recharts (grafici) + `lucide-react` (icone)
- Vitest (unit test)
- Applicazione 100% client-side (nessun backend), lingua UI: Italiano, tema chiaro professionale con `tabular-nums`.

---

## Proprietà dei File (File Ownership — ZERO collisioni)

| Worker | File di proprietà esclusiva | Non modificare |
|---|---|---|
| `engine` | `src/engine/valuation.js`, `src/engine/valuation.test.js` | `src/components/**`, `src/utils/**`, `src/App.jsx` |
| `scenarios` | `src/utils/scenarios.js`, `src/utils/scenarios.test.js` | `src/engine/**`, `src/components/**`, `src/App.jsx` |
| `ui` | `src/components/**`, `src/App.jsx`, `src/index.css` | `src/engine/**`, `src/utils/**` |
| `verifier` | Solo verifica (`npm test`, `npm run build`, test casi limite, preview browser). Non modifica file di produzione: segnala eventuali bug ai rispettivi owner sulla board. | Tutti i file sorgente |

---

## Specifiche Matematiche Obbligatorie

### Unità di misura e convenzioni dei parametri (`inputs`)
Tutti i tassi nel motore sono **decimali** (es. `0.09` = 9%, `0.03` = 3%, `-0.30` = -30%).
La UI converte in percentuale (`* 100` / `/ 100`) solo in fase di visualizzazione/input.
Tutti i valori monetari (`fcf0`, `sbc`, `cash`, `totalDebt`) sono espressi in **milioni** (`$M`), `dilutedShares` in **milioni di azioni** (`M`), `currentPrice` in **valuta per azione** (`$`).

```js
/**
 * @typedef {Object} ValuationInputs
 * @property {string} [ticker]         - Es. "QUAL"
 * @property {string} [companyName]    - Es. "Quality Compounder"
 * @property {string} [currency]       - Es. "$" o "€"
 * @property {number} fcf0             - Free Cash Flow anno 0 ($M)
 * @property {number} sbc              - Stock-Based Compensation ($M, >= 0)
 * @property {boolean} deductSBC       - Se true, sottrae SBC da fcf0
 * @property {number} g1               - Crescita annua anni 1-5 (decimale, es. 0.15)
 * @property {number} g2               - Crescita annua anni 6-10 (decimale, es. 0.10)
 * @property {number} wacc             - WACC / tasso di sconto (decimale, es. 0.09)
 * @property {number} terminalGrowth   - Crescita terminale (decimale, es. 0.03)
 * @property {number} cash             - Liquidità ed equivalenti ($M)
 * @property {number} totalDebt        - Debito totale ($M)
 * @property {number} dilutedShares    - Azioni diluite (M, > 0)
 * @property {number} currentPrice     - Prezzo di mercato corrente per azione ($)
 */
```

### Formule
1. **FCF Rettificato**:
   $$FCF_{\text{base}} = FCF_0 - (\text{deductSBC} \;?\; SBC : 0)$$
2. **Proiezione 10 anni**:
   - Per $t \in \{1, 2, 3, 4, 5\}$: $FCF(t) = FCF(t-1) \cdot (1 + g_1)$, con $FCF(0) = FCF_{\text{base}}$.
   - Per $t \in \{6, 7, 8, 9, 10\}$: $FCF(t) = FCF(t-1) \cdot (1 + g_2)$.
   - Attualizzazione: $PV(t) = \frac{FCF(t)}{(1 + \text{WACC})^t}$.
3. **Terminal Value (Gordon Growth)**:
   - Valido **solo se** $\text{WACC} > \text{terminalGrowth}$ (e $\text{WACC} > -1$, $\text{dilutedShares} > 0$, input finiti).
   - Se $\text{WACC} \le \text{terminalGrowth}$ (o input invalidi): **mai crashare o lanciare eccezioni** — restituire `{ valid: false, error: string, errorCode: string, ... }`.
   - $TV = \frac{FCF_{10} \cdot (1 + \text{terminalGrowth})}{\text{WACC} - \text{terminalGrowth}}$
   - $PV_{TV} = \frac{TV}{(1 + \text{WACC})^{10}}$
4. **Ponte Equity**:
   - $\text{SumPV}_{FCF} = \sum_{t=1}^{10} PV(t)$
   - $\text{EnterpriseValue} = \text{SumPV}_{FCF} + PV_{TV}$
   - $\text{EquityValue} = \text{EnterpriseValue} + \text{Cash} - \text{TotalDebt}$
   - $\text{FairValuePerShare} = \frac{\text{EquityValue}}{\text{DilutedShares}}$
   - $\text{MarginOfSafety} = \frac{\text{FairValuePerShare} - \text{CurrentPrice}}{\text{FairValuePerShare}}$ (valido se $\text{FairValuePerShare} > 0$; se $\text{FairValuePerShare} \le 0$ impostare `marginOfSafety: null` così la UI non mostra una falsa percentuale positiva).
   - $\text{tvShareOfEV} = \text{EnterpriseValue} \ne 0 \;?\; PV_{TV} / \text{EnterpriseValue} : \text{null}$.
5. **Reverse DCF (Bisezione)**:
   - Trova il CAGR uniforme $g$ sui 10 anni ($g_1 = g_2 = g$) tale che $\text{FairValuePerShare}(g) = \text{CurrentPrice}$.
   - Intervallo di ricerca: `[-0.30, +0.60]` (-30% / +60%).
   - Massime iterazioni: `100`.
   - Tolleranza: `1e-5` (`Math.abs(fvMid - currentPrice) <= 1e-5` o ampiezza intervallo `<= 1e-7`).
   - Se `FCF_base <= 0`: restituire `{ valid: false, outOfRange: true, bound: 'non_positive_fcf', impliedCagr: null, error: '...', errorCode: 'NON_POSITIVE_FCF' }`.
   - Se `currentPrice` è fuori dall'intervallo `[fv(-0.30), fv(+0.60)]`: restituire `{ valid: true, outOfRange: true, bound: 'below_min' | 'above_max', impliedCagr: null, minPrice, maxPrice, ... }`.

---

## Contratti API Esportati

### 1. `src/engine/valuation.js`

Esporta le seguenti funzioni (named exports):

- `calculateDCF(inputs)` ->
  ```js
  {
    valid: boolean,
    error: string | null,
    errorCode: 'WACC_LTE_TERMINAL_GROWTH' | 'INVALID_SHARES' | 'INVALID_INPUT' | null,
    fcfBase: number,
    projections: Array<{
      year: number,            // 1..10
      growthRate: number,      // g1 per 1..5, g2 per 6..10
      fcf: number,             // FCF(t) nominale
      discountFactor: number,  // (1 + wacc)^t
      pv: number,              // PV(t) attualizzato
    }>,
    sumPvFcf: number,
    terminalValue: number,
    pvTerminalValue: number,
    enterpriseValue: number,
    netCash: number,           // cash - totalDebt
    equityValue: number,
    fairValuePerShare: number,
    marginOfSafety: number | null,
    upsidePct: number | null,  // currentPrice > 0 ? (fairValuePerShare - currentPrice) / currentPrice : null
    tvShareOfEV: number | null,
  }
  ```
  *(Quando `valid === false`, i campi numerici derivati dal TV/EV sono `null`, mentre `fcfBase` e `projections` sono comunque calcolati se possibile o `[]`.)*

- `calculateSensitivityMatrix(inputs)` ->
  Griglia 5×5 con `wacc` da `wacc - 0.01` a `wacc + 0.01` (passi di `0.005`: `-1.0%, -0.5%, 0%, +0.5%, +1.0%`) e `terminalGrowth` da `terminalGrowth - 0.005` a `terminalGrowth + 0.005` (passi di `0.0025`: `-0.50%, -0.25%, 0%, +0.25%, +0.50%`).
  ```js
  {
    waccValues: number[],            // length 5
    terminalGrowthValues: number[],  // length 5
    rows: Array<Array<{
      wacc: number,
      terminalGrowth: number,
      valid: boolean,
      fairValuePerShare: number | null,
      marginOfSafety: number | null,
      diffPct: number | null,        // (fairValuePerShare - currentPrice) / currentPrice
      isBase: boolean,               // true solo alla cella [2][2]
      error: string | null,
    }>>,
  }
  ```

- `solveReverseDCF(inputs, options?)` ->
  `options` opzionali con default: `{ minRate: -0.30, maxRate: 0.60, maxIterations: 100, tolerance: 1e-5 }`.
  ```js
  {
    valid: boolean,
    impliedCagr: number | null,
    outOfRange: boolean,
    bound: 'below_min' | 'above_max' | 'non_positive_fcf' | null,
    iterations: number,
    calculatedPrice: number | null,
    targetPrice: number,
    minPrice: number | null,
    maxPrice: number | null,
    dcfResult: object | null,        // calculateDCF({ ...inputs, g1: impliedCagr, g2: impliedCagr }) se trovato
    error: string | null,
    errorCode: string | null,
  }
  ```

### 2. `src/utils/scenarios.js`

Esporta (named exports):
- `STORAGE_KEY` (`'dcf-lab:scenarios:v1'`)
- `PRESETS`: array di 2 oggetti preset:
  ```js
  [
    {
      id: 'quality-compounder',
      name: 'Quality Compounder',
      description: '...',
      inputs: { ticker, companyName, currency, fcf0, sbc, deductSBC, g1, g2, wacc, terminalGrowth, cash, totalDebt, dilutedShares, currentPrice }
    },
    {
      id: 'mature-cash-cow',
      name: 'Mature Cash Cow',
      description: '...',
      inputs: { ... }
    }
  ]
  ```
- `DEFAULT_INPUTS`: copia di `PRESETS[0].inputs`
- `loadSavedScenarios()` -> `Array<{ id: string, name: string, ticker: string, savedAt: string, inputs: ValuationInputs }>`
- `saveScenario(name, inputs)` -> salva in `localStorage` (aggiornando se stesso `name` o creandone uno nuovo), ritorna l'array aggiornato.
- `deleteScenario(id)` -> elimina per `id` da `localStorage`, ritorna l'array aggiornato.
- `exportScenarioToJSON(inputs, meta?)` -> stringa JSON formattata.
- `parseScenarioFromJSON(jsonString)` -> `{ ok: true, inputs: ValuationInputs, meta?: object }` oppure `{ ok: false, error: string }`.
- `exportProjectionsToCSV(inputs, dcfResult)` -> stringa CSV completa (intestazioni, proiezioni 1..10, Terminal Value, Ponte Equity).
- `downloadTextFile(content, filename, mimeType)` -> avvia il download nel browser.

---

## Requisiti UI & Verifica
- **Tema chiaro professionale**: sfondo neutro chiaro (`bg-slate-50`), card bianche con bordi nitidi (`border-slate-200`), accenti blu/indaco/smeraldo/rosso per stati, classe `tabular-nums` su tutti i numeri, slider, KPI, tabelle e assi.
- **Colonna sinistra**:
  - Selettore preset rapidi ("Quality Compounder", "Mature Cash Cow") + gestione scenari salvati (salva/carica/elimina, import/export JSON, export CSV).
  - Selettore modalità: **"Modalità DCF"** / **"Modalità Reverse DCF"**.
  - Toggle **"Deduci SBC dal FCF"** (mostra chiaramente `FCF_base = FCF_0 - SBC` quando attivo).
  - Input numerici e slider sincronizzati per i parametri operativi (FCF_0, SBC, g1, g2, WACC, Terminal Growth, Cash, Total Debt, Diluted Shares, Current Price). In modalità Reverse DCF evidenzia chiaramente che `g1` e `g2` sono sostituiti dal CAGR implicito calcolato dal prezzo corrente.
- **Colonna destra**:
  - Banner di avviso/errore gestito (mai crash!) per `WACC <= terminalGrowth`, `FCF_base <= 0`, o `outOfRange: true` nel Reverse DCF.
  - **4 KPI Card**: Fair Value per Azione, Margine di Sicurezza, % Valore dal Terminal Value, CAGR Implicito (Reverse DCF).
  - **Grafico a barre Recharts**: FCF Nominali vs FCF Attualizzati (anni 1–10) + PV Terminal Value, responsive, con tooltip chiaro e formattato.
  - **Heatmap 5×5** (WACC vs Terminal Growth) con scala cromatica verde (sopravvalutazione del fair value rispetto al prezzo corrente -> sottovalutato dal mercato) / rosso (fair value inferiore al prezzo corrente -> sopravvalutato dal mercato), cella base evidenziata, gestione celle non valide (`WACC <= g`).
  - Riepilogo compatto del Ponte Equity (Sum PV FCF + PV TV = EV, + Cash - Debt = Equity Value, / Diluted Shares = Fair Value).

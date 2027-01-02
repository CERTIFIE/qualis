import { describe, expect, it } from "vitest";
import { linesOf } from "./helpers.js";

/** A rule, the lines of the code it reports and the code itself. */
const CASES: [id: string, reported: number[], code: string[]][] = [
  [
    "missing-list-key",
    [1, 2, 3, 4, 5],
    [
      "const a = rows.map((r) => <li>{r}</li>);",
      "const b = rows.map(function (r) { if (r) { return <li />; } return null; });",
      "const c = rows.map((r) => <><b /></>);",
      "const d = Array.from(rows, (r) => r && <li />);",
      "const e = <ul>{[<li />, <li key='a' />]}</ul>;",
      "const f = rows.map((r) => <li key={r.id} />); const g = rows.map((r) => <li {...r} />);",
      "const h = rows.map((r) => r.name); const i = rows.map(toRow); const j = [<li />]; const k = Array.from(rows);",
    ],
  ],
  [
    "index-as-key",
    [1, 2, 3, 4],
    [
      "const a = rows.map((r, i) => <li key={i} />);",
      "const b = rows.map((r, i) => <li key={`row-${i}`} />);",
      "const c = rows.map((r, i) => <li key={String(i)} />);",
      "const d = rows.map((r, i) => r ? <li key={'d' + i.toString()} /> : null);",
      "const e = rows.map((r, i) => <li key={`${r.id}-${i}`} />); const f = rows.map((r, i) => <li />);",
      "const g = rows.map((r, { i }) => <li key={i} />); const h = rows.map((r, i) => <><li key={i} /></>);",
    ],
  ],
  [
    "direct-state-change",
    [3, 4, 5, 6, 7, 8, 14],
    [
      "function A() {",
      "  const [rows, setRows] = useState([]); const [map, setMap] = React.useState(() => new Map());",
      "  rows.push(1);",
      "  rows[0].name = 'a';",
      "  delete rows[0].name;",
      "  rows[0].count++;",
      "  map.set(1, 2);",
      "  const f = () => rows.sort();",
      "  rows.slice().length; rows.set(1); setRows([...rows, 1]); setRows.a = 1; const [other] = use(); other.push(1);",
      "  { const rows = []; rows.push(1); }",
      "}",
      "class B extends React.Component {",
      "  constructor() { super(); this.state = { a: 1 }; }",
      "  f() { this.state.a = 2; }",
      "  g() { this.setState({ a: 2 }); this.other.a = 1; }",
      "}",
      "class C { f() { this.state.a = 1; } }",
    ],
  ],
  [
    "nested-component",
    [1, 2, 3],
    [
      "function A() { const B = () => <b />; return <B />; }",
      "const C = () => { function D() { return <b />; } return <D />; };",
      "function useE() { const F = () => <b />; return F; }",
      "function withG(H) { return function I() { return <H />; }; }",
      "function J() { const row = () => <b />; const Name = () => 'a'; return <i>{row()}</i>; }",
    ],
  ],
  [
    "shown-zero",
    [1, 2, 3, 4],
    [
      "const a = <p>{rows.length && <b />}</p>;",
      "const b = <p>{open && map.size && <b />}</p>;",
      "function C({ n }: { n: number }) { return <p>{n && <b />}</p>; }",
      "function D({ n }: { n?: { m: number } }) { return <p>{n && n.m && <b />}</p>; }",
      "const e = <p>{rows.length > 0 && <b />}{!!rows.length && <b />}{rows.length && 'a'}</p>;",
      "function F({ s }: { s: string }) { return <p title={rows.length && <b />}>{s && <b />}</p>; }",
      "function G({ c }: { c?: string | number | object }) { return <p>{c && <b />}</p>; }",
    ],
  ],
  [
    "new-context-value",
    [1, 2, 3, 4],
    [
      "function A() { return <X.Provider value={{ a: 1 }}><b /></X.Provider>; }",
      "function B() { return <ThemeContext value={[1]}><b /></ThemeContext>; }",
      "function C() { const value = { a: 1 }; return <X.Provider value={value}><b /></X.Provider>; }",
      "const D = () => <X.Provider value={() => 1} />;",
      "function E({ value }) { return <X.Provider value={value}><b /></X.Provider>; }",
      "const F = { a: 1 }; function G() { return <X.Provider value={F}><Y value={{ a: 1 }} /></X.Provider>; }",
      "const h = <X.Provider value={{ a: 1 }} />;",
    ],
  ],
  [
    "image-without-text",
    [1],
    ["const a = <img src='a' />;", "const b = <><img alt='' /><img {...b} /><Img /><img aria-hidden /></>;"],
  ],
  [
    "field-without-label",
    [1],
    [
      "const a = <input placeholder='a' />;",
      "const b = <label htmlFor='b'>b</label>; const c = <input id='b' />;",
      "const d = <Field label='d'><input /></Field>; const e = <FormControl><input /></FormControl>;",
      "const f = <input type={type} {...props} />; const g = <label>g<input /></label>;",
    ],
  ],
  [
    "click-without-keyboard",
    [1, 2],
    [
      "const a = <div onClick={f} />;",
      "const b = <li onClick={() => { g(); }} />;",
      "const c = <div onClick={(e) => e.stopPropagation()} />; const d = <p onClick={(e) => { e.stopPropagation(); }} />;",
      "const e = <div onClick={f} onKeyDown={f} />; const g = <button onClick={f} />;",
    ],
  ],
  [
    "unknown-aria",
    [1, 2],
    ["const a = <b aria-lable='a' />;", "const b = <b role={'buton'} />;", "const c = <b role={r} />;"],
  ],
  [
    "link-without-target",
    [1, 2],
    [
      "const a = <a href='#' />;",
      "const b = <a onClick={f} />;",
      "const c = <a href='javascript:f()' />; const d = <a href={url} />; const e = <a {...props} />;",
    ],
  ],
  [
    "opener-link",
    [1],
    ["const a = <a target='_blank' rel='opener' href='/a' />;", "const b = <a target='_blank' href='/b' />;"],
  ],
];

describe("the rules for React and the elements of a page", () => {
  it.each(CASES)("%s reports the lines it should", async (id, reported, code) => {
    expect([...new Set(await linesOf(id, code.join("\n"), { ext: ".tsx" }))]).toEqual(reported);
  });
});

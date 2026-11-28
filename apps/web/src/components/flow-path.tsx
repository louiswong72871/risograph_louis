const STEPS = ["紙張", "墨色", "印量", "稿件", "付款"] as const;

export function FlowPath() {
  return (
    <ol className="grid grid-cols-2 bg-foreground sm:grid-cols-5">
      {STEPS.map((step, index) => (
        <li key={step} className="border border-foreground bg-card px-4 py-5">
          <span className="block text-xs font-black tracking-[0.18em] text-primary">0{index + 1}</span>
          <span className="mt-2 block text-xl font-black">{step}</span>
        </li>
      ))}
    </ol>
  );
}

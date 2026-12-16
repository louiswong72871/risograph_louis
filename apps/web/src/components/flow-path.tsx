import { ORDER_STEPS } from "@/lib/order-steps";

export function FlowPath() {
  return (
    <ol className="grid grid-cols-1 bg-foreground sm:grid-cols-3">
      {ORDER_STEPS.map((step) => (
        <li key={step.id} className="border border-foreground bg-card px-4 py-5">
          <span className="block text-xs font-black tracking-[0.18em] text-primary">0{step.id}</span>
          <span className="mt-2 block text-xl font-black">{step.title}</span>
        </li>
      ))}
    </ol>
  );
}

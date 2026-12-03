"use client";

import { useState } from "react";
import { formatMoney } from "@/lib/utils";

type Point = { month: string; revenue: string | number; expenses: string | number };

export default function RevenueChart({
  data,
  symbol,
}: {
  data: Point[];
  symbol: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  if (!data.length) {
    return <p className="py-12 text-center text-sm text-slate-400">No revenue data yet.</p>;
  }

  const max = Math.max(
    1,
    ...data.map((d) => Math.max(Number(d.revenue), Number(d.expenses)))
  );

  return (
    <div>
      <div className="mb-3 flex items-center gap-4 text-xs text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-brand-500" /> Revenue
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-slate-300" /> Expenses
        </span>
      </div>
      <div className="flex h-56 items-end gap-1.5 sm:gap-2">
        {data.map((d, i) => {
          const revenue = Number(d.revenue);
          const expenses = Number(d.expenses);
          const rh = Math.max(2, (revenue / max) * 100);
          const eh = Math.max(2, (expenses / max) * 100);
          return (
            <div
              key={d.month}
              className="group relative flex flex-1 flex-col items-center justify-end gap-1"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            >
              {hover === i && (
                <div className="absolute bottom-full z-10 mb-1 w-max rounded-lg bg-slate-900 px-2.5 py-1.5 text-center text-[11px] text-white shadow-lg">
                  <p className="font-semibold">{d.month}</p>
                  <p>Revenue: {formatMoney(revenue, symbol)}</p>
                  <p>Expenses: {formatMoney(expenses, symbol)}</p>
                </div>
              )}
              <div className="flex h-full w-full items-end justify-center gap-0.5">
                <div
                  className="w-1/2 rounded-t bg-brand-500 transition group-hover:bg-brand-600"
                  style={{ height: `${rh}%` }}
                />
                <div
                  className="w-1/2 rounded-t bg-slate-300 transition group-hover:bg-slate-400"
                  style={{ height: `${eh}%` }}
                />
              </div>
              <span className="w-full truncate text-center text-[10px] text-slate-400">
                {d.month.slice(5)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

"use client";
import { useState } from "react";
import { Gauge, Wand2 } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LimitsPanel } from "@/components/limits-panel";
import { PageHeader } from "@/components/page";
import { RulesPanel } from "@/components/rules-panel";

export default function Reglas() {
  const [tab, setTab] = useState<"topes" | "reglas">("topes");
  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <PageHeader title="Topes y reglas" description="Límites de gasto por mes y reglas que ordenan tus movimientos solas" />
      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="topes"><Gauge /> Topes</TabsTrigger>
          <TabsTrigger value="reglas"><Wand2 /> Reglas automáticas</TabsTrigger>
        </TabsList>
      </Tabs>
      {tab === "topes" ? <LimitsPanel /> : <RulesPanel />}
    </div>
  );
}

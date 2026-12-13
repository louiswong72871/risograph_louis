import type { Metadata } from "next";

import { RisographStage } from "@/components/risograph-stage";

export const metadata: Metadata = {
  title: "什麼是孔版",
  description: "孔版印刷和數碼印刷不一樣。了解模版、專色、套印偏差，以及下單時需要準備的檔案。",
};

export default function RisographIntroPage() {
  return <RisographStage />;
}

import type { Metadata } from "next";
import { GenesisExperience } from "@/components/machine/genesis-experience";

export const metadata: Metadata = {
  title: "Play",
  description: "Turn the crank of the Genesis Machine. Paid onchain pulls on Elysium, settled by the contract and verifiable in your browser.",
};

export default function PlayPage() {
  return (
    <div className="mx-auto w-full max-w-[1480px] px-4 pb-8 pt-6 sm:px-6 sm:pt-8">
      <GenesisExperience layout="full" />
    </div>
  );
}

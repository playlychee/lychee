import type { RegistryToken } from "@/config/tokens";
import { STOCKS } from "@/config/tokens";
import { cn } from "@/lib/utils";

/** Small label for tokenised-stock rewards; the full disclosure is in its title and StockDisclosure. */
export function StockBadge({ t, className }: { t: RegistryToken; className?: string }) {
  if (!t.stock) return null;
  return (
    <span
      className={cn("tag whitespace-nowrap border-gold/40 text-gold", className)}
      title={`Tokenised stock tracking ${t.stock.underlying}, issued by ${t.stock.issuer}: ${t.stock.legalForm}. Not the share itself.`}
    >
      Tokenised stock
    </span>
  );
}

/** One-line disclosure for a single tokenised-stock reward (reveal screen). */
export function StockLine({ t, className }: { t: RegistryToken; className?: string }) {
  if (!t.stock) return null;
  return (
    <p className={cn("t-caption", className)}>
      {t.symbol} is a token issued by{" "}
      <a href={t.stock.issuerUrl} target="_blank" rel="noreferrer" className="link">
        {t.stock.issuer}
      </a>{" "}
      that tracks {t.stock.underlying} ({t.stock.legalForm}). It is not the share, carries no shareholder rights through Lychee, and the issuer&rsquo;s terms restrict who may hold it.
    </p>
  );
}

/** The pool-wide disclosure for every tokenised stock in the machine. */
export function StockDisclosure({ className }: { className?: string }) {
  if (!STOCKS.length) return null;
  return (
    <div className={cn("border border-gold/30 bg-bg-1 p-4 text-[13px] leading-[21px] text-fg-1", className)} style={{ borderRadius: 2 }}>
      <div className="panel-title text-gold">Tokenised stocks</div>
      <p className="mt-2">
        {STOCKS.map((t) => t.symbol).join(", ")} are tokens issued by third parties that track the price of a share or fund. They are not the shares themselves and give no
        shareholder rights through Lychee. xStocks (wNVDAx, wQQQx, wSPYx) are issued by Backed and are not offered to US persons; EQTSLA is a limited-recourse debt
        instrument issued by EQX SPC Ltd. (BVI). Their issuers&rsquo; terms restrict who may hold them — check they apply to you before you pull. Lychee is not affiliated
        with any issuer, and a reward is not investment advice.
      </p>
    </div>
  );
}

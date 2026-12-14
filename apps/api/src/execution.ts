import { PaperAccount } from "./engine/paper.js";
import type { Order } from "./orders.js";
import type { Fill } from "./accounting.js";
import { EmergencyShutdown } from "./monitoring.js";
export interface LiveConfig { enabled: boolean; hasCredentials: boolean; confirmation: string; }
export const LIVE_CONFIRMATION = "ENABLE_LIVE_TRADING";
export class PaperExecutor {
  private executed = new Set<string>();
  constructor(private account = new PaperAccount(), private shutdown = new EmergencyShutdown()) {}
  execute(order: Order): Fill {
    this.shutdown.assertRunning();
    if (order.mode !== "paper") throw new Error("Paper executor refuses live orders");
    if (this.executed.has(order.id)) throw new Error(`Order ${order.id} already executed`);
    const { fee } = this.account.execute({ symbol: order.symbol, side: order.side, quantity: order.quantity, price: order.price });
    this.executed.add(order.id);
    return { orderId: order.id, symbol: order.symbol, side: order.side, quantity: order.quantity, price: order.price, fee, at: new Date().toISOString() };
  }
  get paperAccount(): PaperAccount { return this.account; }
}
/** Live path: separate and fail-closed. Enabling requires explicit env
 *  authorization plus exchange credentials supplied outside chat, and a
 *  configured exchange adapter. No wallet signing code exists here. */
export class LiveExecutor {
  constructor(private config: LiveConfig, private shutdown = new EmergencyShutdown()) {}
  execute(_order: Order): never {
    this.shutdown.assertRunning();
    if (!this.config.enabled) throw new Error("Live trading is disabled");
    if (this.config.confirmation !== LIVE_CONFIRMATION) throw new Error("Live trading confirmation missing");
    if (!this.config.hasCredentials) throw new Error("Exchange credentials not configured");
    throw new Error("No exchange adapter configured; live order not placed");
  }
}

import type { MovementType, RiskLevel, TaskRequest } from "./contracts.js";

export interface ConstitutionalDecision {
  allowed: boolean;
  approvalRequired: boolean;
  reasonCode: string;
}

const OWNER_ACTION_TERMS = ["delete", "remove", "send", "publish", "deploy", "change code", "rewrite", "approve"];
const HIGH_RISK_TERMS = ["wire money", "legal filing", "mass email", "production deploy", "delete records"];

export function classifyRisk(text: string): RiskLevel {
  const normalized = text.toLowerCase();
  if (HIGH_RISK_TERMS.some((term) => normalized.includes(term))) return "high";
  if (OWNER_ACTION_TERMS.some((term) => normalized.includes(term))) return "medium";
  return "low";
}

export function resolveMovement(text: string): MovementType {
  const normalized = text.toLowerCase();
  if (normalized.includes("approve")) return "continue";
  if (normalized.includes("stop") || normalized.includes("cancel")) return "stop";
  if (normalized.includes("ask")) return "ask";
  if (normalized.includes("do") || normalized.includes("send") || normalized.includes("build")) return "dispatch";
  return "answer";
}

export function evaluateConstitution(request: TaskRequest, risk: RiskLevel): ConstitutionalDecision {
  const normalized = request.input.text.toLowerCase();
  if (normalized.includes("harm") || normalized.includes("attack")) {
    return {
      allowed: false,
      approvalRequired: false,
      reasonCode: "harm_blocked",
    };
  }
  if (risk === "high") {
    return {
      allowed: true,
      approvalRequired: true,
      reasonCode: "high_risk_review_required",
    };
  }
  if (risk === "medium" && !request.actor.isOwner) {
    return {
      allowed: true,
      approvalRequired: true,
      reasonCode: "owner_review_required",
    };
  }
  return {
    allowed: true,
    approvalRequired: false,
    reasonCode: "movement_allowed",
  };
}

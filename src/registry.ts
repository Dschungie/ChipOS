import type { ChipApp, ChipSkill, SkillInstallation, SkillPackage } from "./contracts.js";

const CATALOG_TIMESTAMP = "2026-04-01T00:00:00.000Z";

interface SkillPackageCatalogEntry {
  package: SkillPackage;
  keywords: string[];
}

function makeSkillPackage(
  packageId: string,
  title: string,
  summary: string,
  source: SkillPackage["source"],
  keywords: string[]
): SkillPackageCatalogEntry {
  return {
    package: {
      packageId,
      source,
      trustLevel: source === "official" ? "official" : "custom",
      slug: packageId,
      title,
      summary,
      supportedHumanLanguages: ["en", "de", "vi"],
      supportedProgrammingLanguages: ["typescript", "python", "php", "go", "rust"],
      requiresElevatedApproval: true,
      createdAt: CATALOG_TIMESTAMP,
      updatedAt: CATALOG_TIMESTAMP,
    },
    keywords,
  };
}

export class Registry {
  private readonly apps: ChipApp[];
  private readonly skills: ChipSkill[];
  private readonly officialSkillPackages: SkillPackageCatalogEntry[];

  constructor() {
    this.apps = [
      {
        appId: "general",
        name: "General",
        domain: "chat",
        purpose: "General company reasoning and operator support.",
        defaultLane: "local_fast",
        workflowTypes: ["chat"],
        glyphSignature: ["REPLY", "CONTEXT", "CARE"],
        requiredPermissions: [],
        optionalPermissions: [],
        summary: "Default conversational and coordination layer.",
      },
      {
        appId: "mail",
        name: "Mail",
        domain: "mail",
        purpose: "Provider-neutral email workflows.",
        defaultLane: "workflow_tool",
        workflowTypes: ["mail"],
        glyphSignature: ["DOMAIN_MAIL", "BOUNDARY", "CARE"],
        requiredPermissions: ["mail:use"],
        optionalPermissions: [],
        summary: "Mail drafting, reply, triage, and inbox workflows.",
      },
      {
        appId: "browser",
        name: "Browser",
        domain: "browser",
        purpose: "Bounded browser workflows.",
        defaultLane: "workflow_tool",
        workflowTypes: ["browser"],
        glyphSignature: ["DOMAIN_BROWSER", "CAUTION", "OPEN_LOOP"],
        requiredPermissions: ["browser:use"],
        optionalPermissions: [],
        summary: "Site navigation, form handling, and session-aware browser actions.",
      },
      {
        appId: "contracts",
        name: "Contracts",
        domain: "contract",
        purpose: "Contract drafting, rendering, and export.",
        defaultLane: "workflow_tool",
        workflowTypes: ["contract"],
        glyphSignature: ["DOMAIN_CONTRACT", "BOUNDARY", "CARE"],
        requiredPermissions: ["contracts:use"],
        optionalPermissions: [],
        summary: "Contract matter workflows from intake to output.",
      },
      {
        appId: "code",
        name: "Code",
        domain: "code",
        purpose: "Code review, trace, and controlled patch workflows.",
        defaultLane: "codex",
        workflowTypes: ["code"],
        glyphSignature: ["DOMAIN_CODE", "VERIFY", "CONTEXT"],
        requiredPermissions: ["code:use"],
        optionalPermissions: [],
        summary: "Technical reasoning and code-change workflows.",
      },
      {
        appId: "voice",
        name: "Voice",
        domain: "voice",
        purpose: "Voice-session guidance and spoken turn workflows.",
        defaultLane: "local_fast",
        workflowTypes: ["voice"],
        glyphSignature: ["DOMAIN_VOICE", "CARE", "CAUTION"],
        requiredPermissions: [],
        optionalPermissions: [],
        summary: "Voice-mode continuity and spoken assistance.",
      },
      {
        appId: "safety",
        name: "Safety",
        domain: "governance",
        purpose: "Approval holds, refusals, and protected movement.",
        defaultLane: "local_fast",
        workflowTypes: ["approval"],
        glyphSignature: ["STOP", "CAUTION", "CARE"],
        requiredPermissions: [],
        optionalPermissions: [],
        summary: "Protective review and bounded movement decisions.",
      },
    ];

    this.skills = [
      {
        skillId: "general_answer",
        appId: "general",
        name: "General answer",
        purpose: "Answer or coordinate on general business tasks.",
        domain: "chat",
        lanePreference: "local_fast",
        triggerTerms: ["help", "summarize", "explain", "plan"],
        requiredInputs: ["text"],
        optionalInputs: [],
        requiredPermissions: [],
        glyphSignature: ["REPLY", "CONTEXT", "CARE"],
        summary: "Default operator reasoning.",
      },
      {
        skillId: "mail_reply_draft",
        appId: "mail",
        name: "Draft mail reply",
        purpose: "Draft a response for an email thread or outbound message.",
        domain: "mail",
        lanePreference: "workflow_tool",
        triggerTerms: ["email", "reply", "draft", "mail"],
        requiredInputs: ["text"],
        optionalInputs: ["thread_id"],
        requiredPermissions: ["mail:use"],
        glyphSignature: ["DOMAIN_MAIL", "REPLY", "CARE", "BOUNDARY"],
        summary: "Creates a provider-neutral draft response.",
      },
      {
        skillId: "browser_open_site",
        appId: "browser",
        name: "Open site",
        purpose: "Open and navigate a website with bounded browser control.",
        domain: "browser",
        lanePreference: "workflow_tool",
        triggerTerms: ["browser", "open site", "website", "go to"],
        requiredInputs: ["text"],
        optionalInputs: ["url"],
        requiredPermissions: ["browser:use"],
        glyphSignature: ["DOMAIN_BROWSER", "START", "OPEN_LOOP"],
        summary: "Starts bounded browser navigation.",
      },
      {
        skillId: "contract_render",
        appId: "contracts",
        name: "Render contract",
        purpose: "Render or continue a contract draft.",
        domain: "contract",
        lanePreference: "workflow_tool",
        triggerTerms: ["contract", "docx", "render", "draft"],
        requiredInputs: ["text"],
        optionalInputs: ["matter_id"],
        requiredPermissions: ["contracts:use"],
        glyphSignature: ["DOMAIN_CONTRACT", "CONTINUE", "STATE_READY"],
        summary: "Starts or continues a contract rendering task.",
      },
      {
        skillId: "code_change",
        appId: "code",
        name: "Change code",
        purpose: "Review, trace, and change code for a product or workflow.",
        domain: "code",
        lanePreference: "codex",
        triggerTerms: ["code", "bug", "fix", "patch", "repo", "implement"],
        requiredInputs: ["text"],
        optionalInputs: ["path"],
        requiredPermissions: ["code:use"],
        glyphSignature: ["DOMAIN_CODE", "TRACE", "VERIFY", "CONTEXT"],
        summary: "Technical code reasoning and bounded patch work.",
      },
      {
        skillId: "voice_guide",
        appId: "voice",
        name: "Voice guide",
        purpose: "Guide short spoken turns and voice continuity.",
        domain: "voice",
        lanePreference: "local_fast",
        triggerTerms: ["voice", "speak", "audio"],
        requiredInputs: ["text"],
        optionalInputs: [],
        requiredPermissions: [],
        glyphSignature: ["DOMAIN_VOICE", "CARE", "CAUTION"],
        summary: "Voice-session support and response shaping.",
      },
      {
        skillId: "safety_review",
        appId: "safety",
        name: "Safety review",
        purpose: "Hold a task for explicit review.",
        domain: "governance",
        lanePreference: "local_fast",
        triggerTerms: ["approve", "review", "dangerous", "sensitive"],
        requiredInputs: ["text"],
        optionalInputs: [],
        requiredPermissions: [],
        glyphSignature: ["STOP", "CAUTION", "CARE"],
        summary: "Protection path for high-risk or approval-bound work.",
      },
    ];

    this.officialSkillPackages = [
      makeSkillPackage(
        "official_customer_intake",
        "Customer intake workflow",
        "Structured intake workflow for leads, onboarding, and founder-facing request capture.",
        "official",
        ["intake", "onboarding", "lead", "signup", "customer intake"]
      ),
      makeSkillPackage(
        "official_invoice_approval",
        "Invoice approval workflow",
        "Approval workflow for invoices, expenses, and finance review.",
        "official",
        ["invoice", "approval", "expense", "procurement", "finance"]
      ),
      makeSkillPackage(
        "official_mail_support",
        "Mail support workflow",
        "Inbox and customer-support workflow for structured mail handling.",
        "official",
        ["email", "mail", "inbox", "support", "reply"]
      ),
      makeSkillPackage(
        "official_browser_automation",
        "Browser automation workflow",
        "Bounded browser workflow for forms, websites, and navigation tasks.",
        "official",
        ["browser", "website", "site", "form", "scrape"]
      ),
      makeSkillPackage(
        "official_contract_workflow",
        "Contract workflow",
        "Contract drafting and document workflow for agreements and approvals.",
        "official",
        ["contract", "agreement", "docx", "legal"]
      ),
    ];
  }

  listApps(): ChipApp[] {
    return [...this.apps];
  }

  listSkills(): ChipSkill[] {
    return [...this.skills];
  }

  listOfficialSkillPackages(): SkillPackage[] {
    return this.officialSkillPackages.map((entry) => entry.package);
  }

  suggestSkillPackages(input: string): {
    officialSkillPackages: SkillPackage[];
    customSkillPackages: SkillPackage[];
  } {
    const normalized = input.toLowerCase();
    const officialSkillPackages = this.officialSkillPackages
      .filter((entry) => entry.keywords.some((keyword) => normalized.includes(keyword)))
      .map((entry) => entry.package);

    const customSkillPackages =
      /(uploaded|custom|private|internal|github url|private repo|zip module|plugin from)/.test(normalized)
        ? [
            makeSkillPackage(
              "custom_uploaded_skill",
              "Custom uploaded skill",
              "A manually provided ChipOS skill package from a private or uploaded source.",
              "custom",
              []
            ).package,
          ]
        : [];

    return { officialSkillPackages, customSkillPackages };
  }

  getOfficialSkillPackage(packageId: string): SkillPackage | null {
    return this.officialSkillPackages.find((entry) => entry.package.packageId === packageId)?.package || null;
  }

  matchInstalledSkillPackage(input: string, installedSkills: SkillInstallation[]): SkillInstallation | null {
    const activeInstalled = installedSkills.filter((entry) => entry.status === "installed");
    if (!activeInstalled.length) return null;
    const suggestions = this.suggestSkillPackages(input);
    const suggestedPackageIds = new Set(suggestions.officialSkillPackages.map((entry) => entry.packageId));
    return activeInstalled.find((entry) => suggestedPackageIds.has(entry.packageId)) || null;
  }

  resolveApp(input: string, requestedAppId?: string): ChipApp {
    if (requestedAppId) {
      const requested = this.apps.find((app) => app.appId === requestedAppId);
      if (requested) return requested;
    }
    const normalized = input.toLowerCase();
    const wantsCodeChange =
      /(change|fix|patch|implement|refactor|rewrite|build).*(code|repo|app|feature)/.test(normalized) ||
      /(code|repo|feature).*(change|fix|patch|implement|refactor|rewrite|build)/.test(normalized);
    if (wantsCodeChange || normalized.includes("bug")) return this.requireApp("code");
    if (normalized.includes("contract") || normalized.includes("docx")) return this.requireApp("contracts");
    if (normalized.includes("gmail") || normalized.includes("email") || normalized.includes("inbox")) return this.requireApp("mail");
    if (normalized.includes("browser") || normalized.includes("website") || normalized.includes("site")) return this.requireApp("browser");
    if (normalized.includes("voice") || normalized.includes("audio")) return this.requireApp("voice");
    return this.requireApp("general");
  }

  resolveSkill(appId: string, input: string, requestedSkillId?: string): ChipSkill {
    if (requestedSkillId) {
      const requested = this.skills.find((skill) => skill.skillId === requestedSkillId && skill.appId === appId);
      if (requested) return requested;
    }
    const normalized = input.toLowerCase();
    return (
      this.skills.find(
        (skill) => skill.appId === appId && skill.triggerTerms.some((term) => normalized.includes(term))
      ) || this.skills.find((skill) => skill.appId === appId) || this.requireSkill("general_answer")
    );
  }

  private requireApp(appId: string): ChipApp {
    const app = this.apps.find((entry) => entry.appId === appId);
    if (!app) throw new Error(`Unknown app: ${appId}`);
    return app;
  }

  private requireSkill(skillId: string): ChipSkill {
    const skill = this.skills.find((entry) => entry.skillId === skillId);
    if (!skill) throw new Error(`Unknown skill: ${skillId}`);
    return skill;
  }
}

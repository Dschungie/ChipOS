import { ChipKernel } from "./kernel.js";

async function main() {
  const kernel = new ChipKernel();
  const request = {
    company: {
      companyId: "company_contagi",
      name: "Contagi Spark",
      industry: "automation",
      primaryJurisdiction: "VN",
    },
    workspace: {
      workspaceId: "workspace_founders",
      companyId: "company_contagi",
      name: "Founders",
    },
    actor: {
      actorId: "actor_dschung",
      workspaceId: "workspace_founders",
      name: "Dschung",
      role: "founder",
      isOwner: true,
    },
    input: {
      text: "Review our onboarding workflow and then change code so the founder chat can learn from repeated successful contract tasks.",
      dataClassification: "confidential",
    },
  } as const;

  const task = await kernel.handleTask(request);
  console.log(JSON.stringify(task, null, 2));
  console.log(JSON.stringify(kernel.getCompanyPolicy(request.company), null, 2));
  console.log(JSON.stringify(kernel.getMemory("company_contagi"), null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

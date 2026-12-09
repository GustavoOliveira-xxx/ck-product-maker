import { z } from "./zod-locale";

const str = (max = 100000) => z.string().max(max).default("");
const strList = (max = 400) => z.array(z.string().max(20000)).max(max).default([]);
const isoDate = () => z.string().max(40).default("");

export const knowledgeStatuses = ["confirmed", "suggested", "pending", "discarded", "needs_validation"] as const;
export const itemStatuses = ["draft", "suggested", "needs_validation", "approved", "discarded"] as const;
export const decisionStatuses = ["proposed", "approved", "rejected", "superseded"] as const;
export const priorities = ["P0", "P1", "P2", "P3"] as const;
export const releases = ["mvp", "next", "future"] as const;
export const complexities = ["XS", "S", "M", "L", "XL"] as const;
export const sources = ["user", "ai", "template", "system"] as const;
export const requirementTypes = [
  "functional",
  "non_functional",
  "business_rule",
  "security",
  "accessibility",
  "integration",
  "constraint",
] as const;
export const severities = ["critical", "high", "medium", "low"] as const;
export const identityModes = ["own", "ck", "generated"] as const;
export const projectPhases = [
  "conception",
  "discovery",
  "scope",
  "architecture",
  "modeling",
  "ux",
  "rules",
  "planning",
  "validation",
  "delivery",
] as const;

export type KnowledgeStatus = (typeof knowledgeStatuses)[number];
export type ItemStatus = (typeof itemStatuses)[number];
export type DecisionStatus = (typeof decisionStatuses)[number];
export type Priority = (typeof priorities)[number];
export type Release = (typeof releases)[number];
export type Complexity = (typeof complexities)[number];
export type Source = (typeof sources)[number];
export type RequirementType = (typeof requirementTypes)[number];
export type Severity = (typeof severities)[number];
export type IdentityMode = (typeof identityModes)[number];
export type ProjectPhase = (typeof projectPhases)[number];

export const knowledgeItemSchema = z.object({
  id: z.string().max(40),
  dimension: z.string().max(60),
  statement: z.string().max(100000),
  status: z.enum(knowledgeStatuses).default("pending"),
  source: z.enum(sources).default("user"),
  note: str(1000),
  createdAt: isoDate(),
  updatedAt: isoDate(),
});

export const messageSchema = z.object({
  id: z.string().max(40),
  role: z.enum(["assistant", "user", "system"]),
  content: z.string().max(100000),
  dimension: str(60),
  context: str(20000),
  options: strList(12),
  engine: z.enum(["local", "ai"]).default("local"),
  createdAt: isoDate(),
});

export const discoverySchema = z.object({
  messages: z.array(messageSchema).max(2000).default([]),
  currentDimension: str(60),
  coveredDimensions: strList(200),
  skippedDimensions: strList(200),
  completeness: z.number().min(0).max(100).default(0),
  lastEngine: z.enum(["local", "ai"]).default("local"),
  lastError: str(1000),
});

export const visionSchema = z.object({
  name: str(200),
  problem: str(),
  solution: str(),
  audience: str(),
  context: str(),
  mainGoal: str(),
  differentiators: str(),
  expectedOutcome: str(),
  productType: str(200),
  businessModel: str(),
  successMetrics: str(),
});

export const decisionSchema = z.object({
  id: z.string().max(40),
  title: z.string().max(300),
  description: str(),
  rationale: str(),
  alternatives: str(20000),
  phase: z.enum(projectPhases).default("conception"),
  status: z.enum(decisionStatuses).default("proposed"),
  source: z.enum(sources).default("user"),
  createdAt: isoDate(),
  decidedAt: isoDate(),
});

export const riskSchema = z.object({
  id: z.string().max(40),
  description: z.string().max(20000),
  impact: z.enum(["high", "medium", "low"]).default("medium"),
  likelihood: z.enum(["high", "medium", "low"]).default("medium"),
  mitigation: str(20000),
  status: z.enum(["open", "mitigated", "accepted", "discarded"]).default("open"),
  source: z.enum(sources).default("system"),
});

export const contradictionSchema = z.object({
  id: z.string().max(40),
  description: z.string().max(20000),
  references: strList(20),
  status: z.enum(["open", "resolved", "dismissed"]).default("open"),
  resolution: str(20000),
  source: z.enum(sources).default("system"),
});

export const requirementSchema = z.object({
  id: z.string().max(40),
  type: z.enum(requirementTypes).default("functional"),
  title: z.string().max(400),
  description: str(),
  rationale: str(20000),
  priority: z.enum(priorities).default("P1"),
  status: z.enum(itemStatuses).default("draft"),
  source: z.enum(sources).default("user"),
  roleIds: strList(40),
  featureIds: strList(80),
  acceptanceCriteria: strList(60),
});

export const roleSchema = z.object({
  id: z.string().max(40),
  name: z.string().max(200),
  description: str(20000),
  permissions: strList(120),
  restrictions: strList(60),
  status: z.enum(itemStatuses).default("draft"),
  source: z.enum(sources).default("user"),
});

export const journeySchema = z.object({
  id: z.string().max(40),
  name: z.string().max(300),
  roleId: str(40),
  goal: str(20000),
  steps: strList(80),
  painPoints: strList(40),
  status: z.enum(itemStatuses).default("draft"),
});

export const useCaseSchema = z.object({
  id: z.string().max(40),
  name: z.string().max(300),
  actor: str(200),
  preconditions: strList(30),
  mainFlow: strList(60),
  alternativeFlows: strList(40),
  postconditions: strList(30),
  requirementIds: strList(40),
  status: z.enum(itemStatuses).default("draft"),
});

export const moduleSchema = z.object({
  id: z.string().max(40),
  name: z.string().max(200),
  description: str(20000),
});

export const featureSchema = z.object({
  id: z.string().max(40),
  moduleId: str(40),
  name: z.string().max(300),
  goal: str(20000),
  description: str(),
  actor: str(300),
  rules: strList(60),
  inputs: strList(60),
  processing: strList(60),
  outputs: strList(60),
  dependencies: strList(40),
  acceptanceCriteria: strList(60),
  priority: z.enum(priorities).default("P1"),
  complexity: z.enum(complexities).default("M"),
  release: z.enum(releases).default("mvp"),
  requirementIds: strList(60),
  status: z.enum(itemStatuses).default("draft"),
  source: z.enum(sources).default("user"),
});

export const techChoiceSchema = z.object({
  id: z.string().max(40),
  layer: z.string().max(120),
  technology: z.string().max(200),
  rationale: str(20000),
  alternatives: str(1000),
  mandatory: z.boolean().default(false),
  status: z.enum(itemStatuses).default("suggested"),
});

export const architectureSchema = z.object({
  style: str(400),
  rationale: str(),
  frontend: str(),
  backend: str(),
  database: str(),
  authentication: str(),
  authorization: str(),
  apis: str(),
  integrations: str(),
  fileStorage: str(),
  externalServices: str(),
  deployment: str(),
  security: str(),
  scalability: str(),
  observability: str(),
  directoryStructure: str(8000),
  mandatoryTechnologies: strList(40),
  preferences: strList(40),
  restrictions: strList(40),
  stack: z.array(techChoiceSchema).max(80).default([]),
});

export const attributeSchema = z.object({
  name: z.string().max(120),
  type: z.string().max(80).default("string"),
  required: z.boolean().default(false),
  unique: z.boolean().default(false),
  defaultValue: str(200),
  description: str(600),
});

export const entitySchema = z.object({
  id: z.string().max(40),
  name: z.string().max(120),
  description: str(20000),
  attributes: z.array(attributeSchema).max(120).default([]),
  indexes: strList(40),
  constraints: strList(40),
  status: z.enum(itemStatuses).default("draft"),
  source: z.enum(sources).default("user"),
});

export const relationshipSchema = z.object({
  id: z.string().max(40),
  from: z.string().max(40),
  to: z.string().max(40),
  cardinality: z.enum(["1:1", "1:N", "N:1", "N:N"]).default("1:N"),
  description: str(600),
  onDelete: z.enum(["cascade", "restrict", "set_null", "no_action"]).default("restrict"),
});

export const dataModelSchema = z.object({
  notes: str(),
  entities: z.array(entitySchema).max(300).default([]),
  relationships: z.array(relationshipSchema).max(600).default([]),
});

export const screenSchema = z.object({
  id: z.string().max(40),
  name: z.string().max(200),
  route: str(300),
  roleIds: strList(20),
  purpose: str(20000),
  layout: str(20000),
  components: strList(80),
  featureIds: strList(40),
  loadingState: str(1000),
  emptyState: str(1000),
  errorState: str(1000),
  responsive: str(1000),
  interactions: strList(40),
  status: z.enum(itemStatuses).default("draft"),
});

export const uxSchema = z.object({
  navigation: str(),
  visualHierarchy: str(),
  layouts: str(),
  components: strList(120),
  interactionPatterns: str(),
  microAnimations: str(),
  accessibility: str(),
  responsiveness: str(),
  loadingBehavior: str(),
  emptyStates: str(),
  errorHandling: str(),
  screens: z.array(screenSchema).max(300).default([]),
});

export const flowSchema = z.object({
  id: z.string().max(40),
  name: z.string().max(300),
  kind: z.enum(["main", "alternative", "exception", "automation", "integration"]).default("main"),
  trigger: str(1000),
  actor: str(300),
  preconditions: strList(30),
  steps: strList(80),
  alternatives: strList(40),
  exceptions: strList(40),
  validations: strList(40),
  postconditions: strList(30),
  featureIds: strList(40),
  status: z.enum(itemStatuses).default("draft"),
});

export const stateMachineSchema = z.object({
  id: z.string().max(40),
  entity: z.string().max(120),
  states: strList(40),
  transitions: z
    .array(
      z.object({
        from: z.string().max(120),
        to: z.string().max(120),
        event: z.string().max(300),
        guard: str(600),
      }),
    )
    .max(200)
    .default([]),
});

export const businessRuleSchema = z.object({
  id: z.string().max(40),
  title: z.string().max(400),
  description: str(),
  condition: str(20000),
  action: str(20000),
  exceptions: str(20000),
  featureIds: strList(40),
  status: z.enum(itemStatuses).default("draft"),
  source: z.enum(sources).default("user"),
});

export const taskSchema = z.object({
  id: z.string().max(40),
  title: z.string().max(400),
  description: str(),
  type: z.enum(["backend", "frontend", "database", "infra", "test", "design", "docs", "integration"]).default("backend"),
  dependencies: strList(40),
  subtasks: strList(40),
  doneCriteria: strList(40),
  estimate: str(40),
  status: z.enum(["todo", "doing", "done"]).default("todo"),
});

export const storySchema = z.object({
  id: z.string().max(40),
  asA: str(300),
  iWant: str(1000),
  soThat: str(1000),
  featureIds: strList(20),
  acceptanceCriteria: strList(40),
  priority: z.enum(priorities).default("P1"),
  tasks: z.array(taskSchema).max(80).default([]),
});

export const epicSchema = z.object({
  id: z.string().max(40),
  name: z.string().max(300),
  goal: str(20000),
  moduleId: str(40),
  order: z.number().int().min(0).max(999).default(0),
  stories: z.array(storySchema).max(120).default([]),
});

export const roadmapSchema = z.object({
  strategy: str(),
  testStrategy: str(),
  definitionOfDone: strList(40),
  implementationOrder: strList(200),
  epics: z.array(epicSchema).max(80).default([]),
});

export const colorSchema = z.object({
  name: z.string().max(80),
  hex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  role: str(200),
});

export const characterSchema = z.object({
  id: z.string().max(40),
  name: z.string().max(200),
  kind: z.enum(["character", "mascot"]).default("character"),
  role: str(1000),
  description: str(),
  personality: strList(30),
  traits: strList(40),
  expressions: strList(40),
  poses: strList(40),
  outfits: strList(30),
  accessories: strList(30),
  artStyle: str(1000),
  colors: z.array(colorSchema).max(20).default([]),
  proportions: str(1000),
  silhouette: str(1000),
  allowedUses: strList(30),
  forbiddenUses: strList(30),
  usageAreas: strList(30),
  referenceAssetIds: strList(40),
  consistencyRules: strList(30),
});

export const identitySchema = z.object({
  mode: z.enum(identityModes).default("own"),
  visualName: str(200),
  concept: str(),
  personality: strList(20),
  positioning: str(20000),
  audience: str(20000),
  graphicStyle: str(1000),
  primary: z.array(colorSchema).max(12).default([]),
  secondary: z.array(colorSchema).max(12).default([]),
  accent: z.array(colorSchema).max(12).default([]),
  neutral: z.array(colorSchema).max(12).default([]),
  semantic: z.array(colorSchema).max(12).default([]),
  headingFont: str(120),
  bodyFont: str(120),
  monoFont: str(120),
  typographyNotes: str(1000),
  iconStyle: str(1000),
  illustrationStyle: str(1000),
  componentStyle: str(1000),
  buttonStyle: str(1000),
  cardStyle: str(1000),
  radius: z.number().min(0).max(48).default(12),
  borderStyle: str(600),
  shadowStyle: str(600),
  gradients: str(1000),
  textures: str(1000),
  decorativeElements: str(1000),
  motionStyle: str(1000),
  backgroundStyle: str(1000),
  artDirection: str(),
  logoRules: strList(30),
  mandatoryElements: strList(30),
  forbiddenElements: strList(30),
  applicationExamples: strList(30),
  consistencyRules: strList(30),
  logoAssetIds: strList(20),
  referenceAssetIds: strList(60),
  characters: z.array(characterSchema).max(30).default([]),
  libraryId: str(40),
  approved: z.boolean().default(false),
});

export const auditIssueSchema = z.object({
  id: z.string().max(40),
  severity: z.enum(severities),
  category: z.string().max(80),
  message: z.string().max(20000),
  target: str(200),
  suggestion: str(20000),
  section: str(60),
});

export const validationSchema = z.object({
  runAt: isoDate(),
  score: z.number().min(0).max(100).default(0),
  issues: z.array(auditIssueSchema).max(500).default([]),
  aiNotes: str(8000),
});

export const deliverySchema = z.object({
  targets: z.array(z.enum(["claude-code", "codex", "generic", "design-ai", "image-ai"])).default(["claude-code", "generic"]),
  includeReferences: z.boolean().default(true),
  extraInstructions: str(100000),
});

export const docOverrideSchema = z.object({
  content: z.string().max(400000),
  editedAt: isoDate(),
});

export const projectKinds = ["product", "academic"] as const;

export const profileSchema = z.object({
  kind: z.enum(projectKinds).default("product"),
  zeroCost: z.boolean().default(false),
  solo: z.boolean().default(false),
  institution: str(300),
  course: str(300),
  advisor: str(300),
  deadline: str(300),
  notes: str(20000),
});

export const projectSpecSchema = z.object({
  profile: profileSchema.default(profileSchema.parse({})),
  vision: visionSchema.default(visionSchema.parse({})),
  knowledge: z.array(knowledgeItemSchema).max(2000).default([]),
  discovery: discoverySchema.default(discoverySchema.parse({})),
  decisions: z.array(decisionSchema).max(500).default([]),
  risks: z.array(riskSchema).max(300).default([]),
  contradictions: z.array(contradictionSchema).max(300).default([]),
  requirements: z.array(requirementSchema).max(1000).default([]),
  roles: z.array(roleSchema).max(60).default([]),
  journeys: z.array(journeySchema).max(120).default([]),
  useCases: z.array(useCaseSchema).max(300).default([]),
  constraints: strList(60),
  dependencies: strList(60),
  modules: z.array(moduleSchema).max(80).default([]),
  features: z.array(featureSchema).max(600).default([]),
  architecture: architectureSchema.default(architectureSchema.parse({})),
  dataModel: dataModelSchema.default(dataModelSchema.parse({})),
  ux: uxSchema.default(uxSchema.parse({})),
  flows: z.array(flowSchema).max(300).default([]),
  businessRules: z.array(businessRuleSchema).max(600).default([]),
  stateMachines: z.array(stateMachineSchema).max(60).default([]),
  roadmap: roadmapSchema.default(roadmapSchema.parse({})),
  identity: identitySchema.default(identitySchema.parse({})),
  validation: validationSchema.default(validationSchema.parse({})),
  delivery: deliverySchema.default(deliverySchema.parse({})),
  docOverrides: z.record(z.string().max(80), docOverrideSchema).default({}),
});

export type KnowledgeItem = z.infer<typeof knowledgeItemSchema>;
export type Message = z.infer<typeof messageSchema>;
export type Discovery = z.infer<typeof discoverySchema>;
export type Vision = z.infer<typeof visionSchema>;
export type Decision = z.infer<typeof decisionSchema>;
export type Risk = z.infer<typeof riskSchema>;
export type Contradiction = z.infer<typeof contradictionSchema>;
export type Requirement = z.infer<typeof requirementSchema>;
export type Role = z.infer<typeof roleSchema>;
export type Journey = z.infer<typeof journeySchema>;
export type UseCase = z.infer<typeof useCaseSchema>;
export type Module = z.infer<typeof moduleSchema>;
export type Feature = z.infer<typeof featureSchema>;
export type TechChoice = z.infer<typeof techChoiceSchema>;
export type Architecture = z.infer<typeof architectureSchema>;
export type Attribute = z.infer<typeof attributeSchema>;
export type Entity = z.infer<typeof entitySchema>;
export type Relationship = z.infer<typeof relationshipSchema>;
export type DataModel = z.infer<typeof dataModelSchema>;
export type Screen = z.infer<typeof screenSchema>;
export type UX = z.infer<typeof uxSchema>;
export type Flow = z.infer<typeof flowSchema>;
export type StateMachine = z.infer<typeof stateMachineSchema>;
export type BusinessRule = z.infer<typeof businessRuleSchema>;
export type Task = z.infer<typeof taskSchema>;
export type Story = z.infer<typeof storySchema>;
export type Epic = z.infer<typeof epicSchema>;
export type Roadmap = z.infer<typeof roadmapSchema>;
export type Color = z.infer<typeof colorSchema>;
export type Character = z.infer<typeof characterSchema>;
export type Identity = z.infer<typeof identitySchema>;
export type AuditIssue = z.infer<typeof auditIssueSchema>;
export type Validation = z.infer<typeof validationSchema>;
export type Delivery = z.infer<typeof deliverySchema>;
export type ProjectSpec = z.infer<typeof projectSpecSchema>;
export type ProjectProfile = z.infer<typeof profileSchema>;

export const projectStatuses = ["discovery", "specifying", "awaiting_validation", "completed", "archived"] as const;
export type ProjectStatus = (typeof projectStatuses)[number];

export interface ProjectSummary {
  id: string;
  name: string;
  description: string;
  templateId: string;
  status: ProjectStatus;
  phase: ProjectPhase;
  progress: number;
  revision: number;
  createdAt: string;
  updatedAt: string;
  lastOpenedAt: string;
  pendingCount: number;
  documentCount: number;
}

export interface ProjectRecord extends ProjectSummary {
  spec: ProjectSpec;
}

export interface VersionSummary {
  id: string;
  projectId: string;
  version: number;
  summary: string;
  sections: string[];
  reason: string;
  author: string;
  createdAt: string;
}

export interface AssetRecord {
  id: string;
  projectId: string | null;
  kind: string;
  name: string;
  mimeType: string;
  size: number;
  label: string;
  notes: string;
  createdAt: string;
  url: string;
}

export function emptySpec(): ProjectSpec {
  return projectSpecSchema.parse({});
}

export function parseSpec(input: unknown): ProjectSpec {
  return projectSpecSchema.parse(input ?? {});
}

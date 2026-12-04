import technicalAlignment from "@/assets/covers/technical-alignment.jpg";
import interpretability from "@/assets/covers/interpretability.jpg";
import evals from "@/assets/covers/evals.jpg";
import governance from "@/assets/covers/governance.jpg";
import fieldBuilding from "@/assets/covers/field-building.jpg";
import upskilling from "@/assets/covers/upskilling.jpg";
import travel from "@/assets/covers/travel.jpg";
import compute from "@/assets/covers/compute.jpg";
import communications from "@/assets/covers/communications.jpg";
import type { CauseArea } from "@/types";

export const COVERS: Record<CauseArea, string> = {
  "technical-alignment": technicalAlignment,
  interpretability,
  evals,
  governance,
  "field-building": fieldBuilding,
  upskilling,
  travel,
  compute,
  communications,
};

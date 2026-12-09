import model from './academicSvm.json' with { type: 'json' };
import { EXPLORER_SIMULATION_POLICIES, EXPLORER_SVM_ALGORITHM } from './explorerPolicies.js';

// The classroom operating threshold is independent of the fitted intercept.
const classroomThreshold = 60;
const fittedTotal = model.weights.gpa + model.weights.sat;
export const EXPLORER_SVM_POLICIES = EXPLORER_SIMULATION_POLICIES.map(policy => {
  // Keep the original SVM scale for Academic Focus. For the other two
  // policies, preserve the 70-point academic budget and all background rules.
  const scale = policy.id === 'academic' ? 1 : (policy.weights.gpa + policy.weights.sat) / fittedTotal;
  return {
    ...policy,
    algorithm: EXPLORER_SVM_ALGORITHM,
    threshold: classroomThreshold,
    weights: { gpa: model.weights.gpa * scale, sat: model.weights.sat * scale },
  };
});

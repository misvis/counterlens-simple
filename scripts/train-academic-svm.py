"""Refit the local Academic Focus demo with scikit-learn and Node.js."""

import json
from pathlib import Path
import subprocess

import numpy as np
import sklearn
from sklearn.preprocessing import StandardScaler
from sklearn.svm import LinearSVC


ROOT = Path(__file__).resolve().parents[1]
# Use the same generator and SAT projection as the page, with independent seeds.
generate = """
import { createSyntheticRecords } from './shared/classroomDataset.js';
import { satScoreToPercentile } from './shared/satPercentiles.js';
const rows = createSyntheticRecords(800, { featureSeed: 2031, labelSeed: 4099 });
console.log(JSON.stringify(rows.map(r => [r.gpa, satScoreToPercentile(r.sat), r.referenceOutcome])));
"""
rows = json.loads(subprocess.check_output(
    ["node", "--input-type=module", "-e", generate], cwd=ROOT, text=True
))
features = np.array([row[:2] for row in rows])
labels = np.array([row[2] for row in rows])
scaler = StandardScaler().fit(features)
model = LinearSVC(C=1, dual=False, random_state=0).fit(scaler.transform(features), labels)

# Express the learned margin in the page's existing GPA and percentile units:
# margin = weights @ [(GPA-2.4)/1.6, SAT/100] + bias.
raw = model.coef_[0] / scaler.scale_
weights = raw * [1.6, 100]
bias = model.intercept_[0] + raw @ (np.array([2.4, 0]) - scaler.mean_)
if not (np.all(weights > 0) and 0 < -bias < weights.sum()):
    raise ValueError("The fitted model requires a different slider range.")
# Move the intercept into the cutoff. A common positive multiplier puts the
# exact default boundary on an integer tick and keeps all scores within 0–100.
threshold = int(np.floor(-bias * 100 / weights.sum()))
if threshold < 1:
    raise ValueError("Default boundary is too close to zero for integer ticks.")
scale = threshold / -bias
points = weights * scale
page_scores = ((features - [2.4, 0]) / [1.6, 100]) @ points
np.testing.assert_allclose(page_scores - threshold, scale * model.decision_function(
    scaler.transform(features)), atol=1e-10)
artifact = {
    "estimator": "LinearSVC", "sklearnVersion": sklearn.__version__,
    "trainingRecords": len(rows), "target": "referenceOutcome",
    "weights": dict(zip(["gpa", "sat"], points)), "learnedThreshold": threshold,
}
path = ROOT / "shared" / "academicSvm.json"
path.write_text(json.dumps(artifact, indent=2) + "\n", encoding="utf-8")
print(path.read_text(encoding="utf-8"))

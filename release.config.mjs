import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import config from 'semantic-release-preconfigured-conventional-commits' with {type: 'json'};

// Where releases are published:
// - "auto": PyPI for projects created from the template, TestPyPI for the template itself and forks;
// - "testpypi" or "pypi": always there.
const publishTo = "auto";

if (!["auto", "testpypi", "pypi"].includes(publishTo)) {
    throw new Error(`Invalid publishTo: ${publishTo}`);
}

// The event that triggered the workflow describes the repository; without it (local runs) assume TestPyPI.
const eventPath = process.env.GITHUB_EVENT_PATH;
const repository = eventPath ? JSON.parse(readFileSync(eventPath, "utf8")).repository : undefined;
const isProject = repository !== undefined && !repository.is_template && !repository.fork;
const testPypi = publishTo === "auto" ? !isProject : publishTo === "testpypi";

// The initial commit of a project created from the template still has the template's names: never release it.
let dryRun = false;
try {
    execSync("git rev-parse --verify HEAD^1", { stdio: "ignore" });
} catch {
    dryRun = true;
}
config.dryRun = dryRun; // no tag either

const pypiToken = process.env.PYPI_TOKEN;
const testPypiToken = process.env.TEST_PYPI_TOKEN;

// Publishing to (Test)PyPI happens in `prepare`, i.e. before @semantic-release/git commits and
// before the tag is pushed: if the upload fails, no release commit or tag is produced.
let publishCmd = `uv publish --token `;

if (testPypi) {
    publishCmd += `${testPypiToken} --index testpypi`;
} else {
    publishCmd += `${pypiToken}`;
}

// Fail in verifyConditions, before anything is built, if the token for the target index is missing.
const tokenVar = testPypi ? "TEST_PYPI_TOKEN" : "PYPI_TOKEN";
const verifyConditionsCmd = dryRun
    ? undefined
    : `test -n "$${tokenVar}" || { echo "${tokenVar} is not set" >&2; exit 1; }`;

const prepareCmd = `uv version \${nextRelease.version} && uv build && ${publishCmd}`;

config.plugins.push(
    ["@semantic-release/exec", {
        "verifyConditionsCmd": verifyConditionsCmd,
        "prepareCmd": prepareCmd,
    }]
)

if (!dryRun) {
    config.plugins.push(
        ["@semantic-release/github", {
            "assets": [
                // Not dist/*: `uv build` also writes dist/.gitignore, which would be uploaded.
                { "path": "dist/*.whl" },
                { "path": "dist/*.tar.gz" },
            ]
        }],
        ["@semantic-release/git", {
            "assets": [
                "CHANGELOG.md",
                "pyproject.toml",
                "uv.lock"
            ],
            "message": "chore(release): ${nextRelease.version} [skip ci]\n\n${nextRelease.notes}"
        }]
    );
}

export default config;
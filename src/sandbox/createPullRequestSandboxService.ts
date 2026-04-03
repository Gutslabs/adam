import { Sandbox } from "@e2b/code-interpreter";

type SandboxCommandResult = {
  stdout?: string;
  stderr?: string;
  exitCode?: number;
};

type SandboxLike = {
  sandboxId?: string;
  commands: {
    run(command: string, options?: { timeoutMs?: number }): Promise<SandboxCommandResult>;
  };
  kill?(): Promise<void>;
  close?(): Promise<void>;
};

export type PullRequestValidationResult = {
  passed: boolean;
  stdout: string;
  stderr: string;
  commands: string[];
  sandboxId: string | null;
  failureReason: string | null;
};

export type PullRequestSandboxService = {
  validatePullRequest(input: {
    repoUrl: string;
    headRef: string;
  }): Promise<PullRequestValidationResult>;
};

export const createPullRequestSandboxService = ({
  apiKey,
  sandboxFactory = async () => Sandbox.create({ apiKey }),
  timeoutMs = 120_000,
}: {
  apiKey?: string;
  sandboxFactory?: () => Promise<SandboxLike>;
  timeoutMs?: number;
}): PullRequestSandboxService => ({
  async validatePullRequest({ repoUrl, headRef }) {
    const bunEnv =
      'export BUN_INSTALL="$HOME/.bun"; export PATH="$BUN_INSTALL/bin:$PATH"';
    const ensureBunCommand =
      `${bunEnv}; command -v bun >/dev/null 2>&1 || ` +
      '(curl -fsSL https://bun.sh/install | bash)';
    const commands = [
      `git clone --depth 1 --branch ${headRef} ${repoUrl} repo`,
      ensureBunCommand,
      `${bunEnv}; cd repo && bun install`,
      `${bunEnv}; cd repo && bun test`,
    ];

    if (!apiKey && sandboxFactory === undefined) {
      return {
        passed: false,
        stdout: "",
        stderr: "",
        commands,
        sandboxId: null,
        failureReason: "e2b_api_key_missing",
      };
    }

    const sandbox = await sandboxFactory();
    const stdout: string[] = [];
    const stderr: string[] = [];

    try {
      for (const command of commands) {
        const result = await sandbox.commands.run(command, { timeoutMs });

        if (result.stdout) {
          stdout.push(result.stdout);
        }

        if (result.stderr) {
          stderr.push(result.stderr);
        }

        if (typeof result.exitCode === "number" && result.exitCode !== 0) {
          return {
            passed: false,
            stdout: stdout.join("\n"),
            stderr: stderr.join("\n"),
            commands,
            sandboxId: sandbox.sandboxId ?? null,
            failureReason: "command_failed",
          };
        }
      }

      return {
        passed: true,
        stdout: stdout.join("\n"),
        stderr: stderr.join("\n"),
        commands,
        sandboxId: sandbox.sandboxId ?? null,
        failureReason: null,
      };
    } catch (error) {
      return {
        passed: false,
        stdout: stdout.join("\n"),
        stderr:
          stderr.join("\n") +
          (error instanceof Error ? `\n${error.message}` : "\nunknown_e2b_error"),
        commands,
        sandboxId: sandbox.sandboxId ?? null,
        failureReason:
          error instanceof Error && error.message.toLowerCase().includes("timeout")
            ? "timeout"
            : "sandbox_error",
      };
    } finally {
      if (sandbox.kill) {
        await sandbox.kill();
      } else if (sandbox.close) {
        await sandbox.close();
      }
    }
  },
});

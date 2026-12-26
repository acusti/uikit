import { spawnSync } from 'node:child_process';

function git(...args) {
    const { error, status, stderr, stdout } = spawnSync('git', args, {
        encoding: 'utf8',
    });
    if (error) throw error;
    if (status === 0) return stdout.trim();
    console.error(`\`git ${args.join(' ')}\` failed:\n${stderr}`);
    process.exit(1);
}

// Exits if the current branch lacks commits that its upstream has, because the push
// that ends a release would be rejected after the packages are already on npm.
export function assertNotBehindUpstream(nextSteps) {
    const upstream = git('rev-parse', '--abbrev-ref', '@{upstream}');
    git('fetch', '--quiet');
    const missing = git('log', '--format=  %h %s', 'HEAD..@{upstream}');
    if (missing === '') return;
    console.error(
        `This branch is behind ${upstream}, which has these commits:\n  ${missing}\n\nRun \`git pull --rebase && ${nextSteps}\`.`,
    );
    process.exit(1);
}

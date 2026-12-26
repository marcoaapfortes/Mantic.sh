const { execFileSync } = require('node:child_process');
const { version } = require('../package.json');
const lock = require('../package-lock.json');

function git(...args) {
    return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

function cleanMain() {
    if (git('branch', '--show-current') !== 'main' || git('status', '--porcelain')) {
        throw new Error('Commit your changes on main before releasing.');
    }
    return git('rev-parse', 'HEAD');
}

if (version !== lock.version || version !== lock.packages[''].version) {
    throw new Error('Package and lockfile versions differ.');
}
const commit = cleanMain();
const tag = `v${version}`;
const ref = `refs/tags/${tag}`;
if (git('ls-remote', '--tags', 'origin', ref)) {
    throw new Error(`${tag} already exists on origin.`);
}

execFileSync(process.execPath, [process.env.npm_execpath, 'run', 'ci'], { stdio: 'inherit' });
if (cleanMain() !== commit) throw new Error('HEAD changed during CI. Run the release again.');

// A failed push may have left the local tag in place.
if (!git('tag', '--list', tag)) git('tag', '-a', tag, commit, '-m', tag);
if (git('rev-parse', `${ref}^{commit}`) !== commit) {
    throw new Error(`${tag} points to a different commit.`);
}
git('push', '--atomic', 'origin', `${commit}:refs/heads/main`, `${ref}:${ref}`);
console.log(`Pushed main and ${tag} to origin.`);

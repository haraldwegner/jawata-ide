// Checks the build target. jawata-ide is the desktop (electron) app only: the variable THEIA_TARGET may be unset
// or `electron`; any other value is refused with exit 1 (there is no browser target, requirement R9).
const value = process.env.THEIA_TARGET;
const refuses = (value) => value !== undefined && value !== 'electron';

if (refuses(value)) {
  console.log(`THEIA_TARGET=${value} is not supported: jawata-ide is the desktop (electron) app only; there is no browser target (requirement R9)`);
  process.exit(1);
}
console.log('target: electron');
process.exit(0);

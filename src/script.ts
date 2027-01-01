import { createSuperCm, type SuperCm } from './compat';

// The version for a script tag creates the same global object as the jQuery version did.
(window as unknown as { superCm: SuperCm }).superCm = createSuperCm();

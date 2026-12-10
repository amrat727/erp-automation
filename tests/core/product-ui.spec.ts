import { consistencySuite } from './_helpers/master-ui';
import { PRODUCT_SCREENS } from './_helpers/product.config';

/* CORE > PRODUCT - UI / UX consistency: the SAME checks as Region (see master-ui.ts) */
consistencySuite('PRD', 'Product', PRODUCT_SCREENS);

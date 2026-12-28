declare namespace App {
  interface Locals {
    content: import('./server/content').SiteContent;
    user: import('./server/auth').User; // set on every /admin and /api/admin request that needs a sign-in
  }
}

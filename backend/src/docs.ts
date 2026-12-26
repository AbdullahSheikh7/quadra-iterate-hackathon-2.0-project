export function buildOpenApiDocument() {
  const bearer = { bearerAuth: [] };
  const paged = {
    type: 'object',
    properties: {
      items: { type: 'array', items: { type: 'object' } },
      nextCursor: { type: 'string', nullable: true },
      hasMore: { type: 'boolean' },
    },
  };

  return {
    openapi: '3.1.0',
    info: {
      title: 'QUADRA API',
      version: '1.0.0',
      description:
        "Lifetime university platform backend. Every tenant resource is scoped to the authenticated user's university. Cross-tenant identifiers return 404.",
    },
    servers: [{ url: '/api/v1' }],
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      },
    },
    tags: [
      { name: 'Auth' },
      { name: 'Metadata' },
      { name: 'Users' },
      { name: 'Groups & Chat' },
      { name: 'Feed' },
      { name: 'Recommendations' },
      { name: 'Alumni' },
      { name: 'Carpool' },
      { name: 'Marketplace' },
      { name: 'Boosts' },
      { name: 'Societies' },
      { name: 'Elections' },
      { name: 'Hub' },
      { name: 'AI' },
      { name: 'Notifications' },
      { name: 'Reports' },
      { name: 'Admin' },
    ],
    paths: {
      '/auth/register': {
        post: {
          tags: ['Auth'],
          summary: 'Register with a university ID and .edu.pk email',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['universityIdNumber', 'email', 'password'],
                  properties: {
                    universityIdNumber: { type: 'string' },
                    email: { type: 'string', format: 'email' },
                    password: { type: 'string', minLength: 12 },
                    displayName: { type: 'string' },
                  },
                },
              },
            },
          },
          responses: { '201': { description: 'Verification email sent' } },
        },
      },
      '/auth/verify-email': {
        post: { tags: ['Auth'], summary: 'Verify university email and start a session' },
      },
      '/auth/login': { post: { tags: ['Auth'], summary: 'Sign in with email and password' } },
      '/auth/mfa/login': { post: { tags: ['Auth'], summary: 'Complete a TOTP MFA challenge' } },
      '/auth/refresh': { post: { tags: ['Auth'], summary: 'Rotate the refresh session' } },
      '/auth/logout': { post: { tags: ['Auth'], summary: 'Revoke the current session' } },
      '/auth/me': { get: { tags: ['Auth'], summary: 'Current user', security: [bearer] } },
      '/auth/mfa/setup': {
        post: { tags: ['Auth'], summary: 'Start TOTP setup', security: [bearer] },
      },
      '/auth/mfa/verify': {
        post: { tags: ['Auth'], summary: 'Enable MFA and get recovery codes', security: [bearer] },
      },
      '/auth/sessions': {
        get: { tags: ['Auth'], summary: 'List active sessions', security: [bearer] },
      },
      '/metadata/universities': {
        get: { tags: ['Metadata'], summary: 'List active universities' },
      },
      '/metadata/interests': { get: { tags: ['Metadata'], summary: 'List interest taxonomy' } },
      '/metadata/cohorts': {
        get: { tags: ['Metadata'], summary: 'University hierarchy', security: [bearer] },
      },
      '/users/me/profile': {
        patch: { tags: ['Users'], summary: 'Update profile', security: [bearer] },
      },
      '/users/me/privacy': {
        patch: { tags: ['Users'], summary: 'Update privacy settings', security: [bearer] },
      },
      '/users/me/interests': {
        get: { tags: ['Users'], summary: 'List interests', security: [bearer] },
        put: { tags: ['Users'], summary: 'Replace interests', security: [bearer] },
      },
      '/users/me/export': {
        get: { tags: ['Users'], summary: 'Export my data', security: [bearer] },
      },
      '/users/{id}': {
        get: { tags: ['Users'], summary: 'Public profile in my university', security: [bearer] },
      },
      '/groups/mine': {
        get: { tags: ['Groups & Chat'], summary: 'My groups', security: [bearer] },
      },
      '/groups/hierarchy': {
        get: {
          tags: ['Groups & Chat'],
          summary: 'Batch/department/section groups',
          security: [bearer],
        },
      },
      '/groups/{id}/messages': {
        get: { tags: ['Groups & Chat'], summary: 'List messages', security: [bearer] },
        post: { tags: ['Groups & Chat'], summary: 'Send a message', security: [bearer] },
      },
      '/feed': { get: { tags: ['Feed'], summary: 'Tenant-aware feed', security: [bearer] } },
      '/feed/reels': { get: { tags: ['Feed'], summary: 'Reels', security: [bearer] } },
      '/feed/{id}': {
        get: { tags: ['Feed'], summary: 'Get post', security: [bearer] },
        delete: { tags: ['Feed'], summary: 'Delete post', security: [bearer] },
      },
      '/feed/{id}/comments': {
        get: { tags: ['Feed'], summary: 'List comments', security: [bearer] },
        post: { tags: ['Feed'], summary: 'Add comment', security: [bearer] },
      },
      '/recommendations': {
        get: { tags: ['Recommendations'], summary: 'Personalized feed', security: [bearer] },
      },
      '/recommendations/trending': {
        get: { tags: ['Recommendations'], summary: 'Trending feed', security: [bearer] },
      },
      '/recommendations/preferences': {
        get: {
          tags: ['Recommendations'],
          summary: 'My recommendation preferences',
          security: [bearer],
        },
        put: { tags: ['Recommendations'], summary: 'Update preferences', security: [bearer] },
      },
      '/alumni': {
        get: { tags: ['Alumni'], summary: 'Search alumni in my university', security: [bearer] },
      },
      '/carpools': {
        get: { tags: ['Carpool'], summary: 'List rides', security: [bearer] },
        post: { tags: ['Carpool'], summary: 'Offer a ride', security: [bearer] },
      },
      '/carpools/{id}/book': {
        post: { tags: ['Carpool'], summary: 'Book seats', security: [bearer] },
      },
      '/marketplace/listings': {
        get: { tags: ['Marketplace'], summary: 'List marketplace listings', security: [bearer] },
        post: { tags: ['Marketplace'], summary: 'Create a listing', security: [bearer] },
      },
      '/marketplace/startups': {
        get: { tags: ['Marketplace'], summary: 'List startups', security: [bearer] },
        post: { tags: ['Marketplace'], summary: 'Create a startup', security: [bearer] },
      },
      '/marketplace/startups/{id}/apply': {
        post: { tags: ['Marketplace'], summary: 'Apply to a startup', security: [bearer] },
      },
      '/boosts/plans': { get: { tags: ['Boosts'], summary: 'Boost plans', security: [bearer] } },
      '/boosts': {
        post: { tags: ['Boosts'], summary: 'Create a simulated boost', security: [bearer] },
      },
      '/societies': {
        get: { tags: ['Societies'], summary: 'List societies', security: [bearer] },
        post: { tags: ['Societies'], summary: 'Create a society', security: [bearer] },
      },
      '/societies/{id}/join': {
        post: { tags: ['Societies'], summary: 'Join a society', security: [bearer] },
      },
      '/societies/{id}/announcements': {
        post: { tags: ['Societies'], summary: 'Publish an announcement', security: [bearer] },
      },
      '/elections': {
        get: { tags: ['Elections'], summary: 'List elections', security: [bearer] },
        post: { tags: ['Elections'], summary: 'Create an election', security: [bearer] },
      },
      '/elections/{id}/vote': {
        post: { tags: ['Elections'], summary: 'Cast an anonymous vote', security: [bearer] },
      },
      '/elections/{id}/receipt': {
        get: { tags: ['Elections'], summary: 'My vote receipt', security: [bearer] },
      },
      '/hub/notices': {
        get: { tags: ['Hub'], summary: 'List notices', security: [bearer] },
        post: { tags: ['Hub'], summary: 'Publish a notice', security: [bearer] },
      },
      '/hub/labs': {
        get: { tags: ['Hub'], summary: 'List faculty labs', security: [bearer] },
        post: { tags: ['Hub'], summary: 'Create a faculty lab', security: [bearer] },
      },
      '/hub/labs/{id}/apply': {
        post: { tags: ['Hub'], summary: 'Apply to a lab', security: [bearer] },
      },
      '/ai/career': { post: { tags: ['AI'], summary: 'Career guidance', security: [bearer] } },
      '/ai/bio': { post: { tags: ['AI'], summary: 'Profile bio generator', security: [bearer] } },
      '/ai/study-plan': {
        post: { tags: ['AI'], summary: 'Study plan generator', security: [bearer] },
      },
      '/ai/summarize': { post: { tags: ['AI'], summary: 'Summarise notes', security: [bearer] } },
      '/ai/ask': { post: { tags: ['AI'], summary: 'Campus assistant', security: [bearer] } },
      '/notifications': {
        get: { tags: ['Notifications'], summary: 'List notifications', security: [bearer] },
      },
      '/reports': { post: { tags: ['Reports'], summary: 'Report content', security: [bearer] } },
      '/reports/flags': {
        get: { tags: ['Reports'], summary: 'Moderation queue', security: [bearer] },
      },
      '/admin/stats': {
        get: { tags: ['Admin'], summary: 'University statistics', security: [bearer] },
      },
      '/admin/audit': { get: { tags: ['Admin'], summary: 'Audit log', security: [bearer] } },
      '/admin/users': { get: { tags: ['Admin'], summary: 'List users', security: [bearer] } },
      '/admin/domains': {
        get: { tags: ['Admin'], summary: 'List .edu.pk domains', security: [bearer] },
        post: { tags: ['Admin'], summary: 'Register a .edu.pk domain', security: [bearer] },
      },
    },
    schemas: { Paged: paged },
  };
}

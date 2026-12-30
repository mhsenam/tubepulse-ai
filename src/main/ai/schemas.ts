export const DIAGNOSTIC_JSON_SCHEMA = {
  type: 'object',
  required: ['healthScore', 'scoresBreakdown', 'summaryMd', 'strengths', 'weaknesses', 'actionPlan'],
  properties: {
    healthScore: { type: 'integer', minimum: 0, maximum: 100 },
    scoresBreakdown: {
      type: 'object',
      required: [
        'packagingCtr',
        'retentionPacing',
        'uploadConsistency',
        'discoveryBrowseSearch',
        'subscriberConversion',
      ],
      properties: {
        packagingCtr: { type: 'integer', minimum: 0, maximum: 100 },
        retentionPacing: { type: 'integer', minimum: 0, maximum: 100 },
        uploadConsistency: { type: 'integer', minimum: 0, maximum: 100 },
        discoveryBrowseSearch: { type: 'integer', minimum: 0, maximum: 100 },
        subscriberConversion: { type: 'integer', minimum: 0, maximum: 100 },
      },
    },
    summaryMd: { type: 'string' },
    strengths: {
      type: 'array',
      items: {
        type: 'object',
        required: ['title', 'evidence', 'impact'],
        properties: {
          title: { type: 'string' },
          evidence: { type: 'string' },
          impact: { type: 'string', enum: ['high', 'medium', 'low'] },
        },
      },
    },
    weaknesses: {
      type: 'array',
      items: {
        type: 'object',
        required: ['title', 'evidence', 'impact'],
        properties: {
          title: { type: 'string' },
          evidence: { type: 'string' },
          impact: { type: 'string', enum: ['high', 'medium', 'low'] },
        },
      },
    },
    actionPlan: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'phase', 'title', 'description', 'expectedImpact', 'completed'],
        properties: {
          id: { type: 'string' },
          phase: { type: 'string', enum: ['quick_wins', 'structural_fixes', 'long_term_bets'] },
          title: { type: 'string' },
          description: { type: 'string' },
          expectedImpact: { type: 'string' },
          completed: { type: 'boolean' },
        },
      },
    },
  },
};

export const SCHEDULE_AUDIT_JSON_SCHEMA = {
  type: 'object',
  required: ['optimalWindows', 'detectedIssues', 'recommendations'],
  properties: {
    optimalWindows: {
      type: 'array',
      items: {
        type: 'object',
        required: ['day', 'timeRange', 'intensity', 'reason'],
        properties: {
          day: { type: 'string' },
          timeRange: { type: 'string' },
          intensity: { type: 'string', enum: ['peak', 'high', 'medium'] },
          reason: { type: 'string' },
        },
      },
    },
    detectedIssues: {
      type: 'array',
      items: {
        type: 'object',
        required: ['videoTitle', 'scheduledAt', 'severity', 'issue'],
        properties: {
          videoTitle: { type: 'string' },
          scheduledAt: { type: 'string' },
          severity: { type: 'string', enum: ['critical', 'warning', 'info'] },
          issue: { type: 'string' },
        },
      },
    },
    recommendations: {
      type: 'array',
      items: {
        type: 'object',
        required: ['videoTitle', 'currentSlot', 'recommendedSlot', 'reasoning'],
        properties: {
          videoTitle: { type: 'string' },
          currentSlot: { type: 'string' },
          recommendedSlot: { type: 'string' },
          reasoning: { type: 'string' },
        },
      },
    },
  },
};

export const ALGORITHM_BRIEFING_JSON_SCHEMA = {
  type: 'object',
  required: ['title', 'keySignals', 'channelGapMapping'],
  properties: {
    title: { type: 'string' },
    keySignals: {
      type: 'array',
      items: {
        type: 'object',
        required: ['signalName', 'weight', 'explanation', 'benchmark'],
        properties: {
          signalName: { type: 'string' },
          weight: { type: 'string', enum: ['critical', 'high', 'emerging'] },
          explanation: { type: 'string' },
          benchmark: { type: 'string' },
        },
      },
    },
    channelGapMapping: {
      type: 'array',
      items: {
        type: 'object',
        required: ['signalName', 'channelStatus', 'observedEvidence', 'tacticalFix'],
        properties: {
          signalName: { type: 'string' },
          channelStatus: { type: 'string', enum: ['strong', 'needs_work', 'critical_gap'] },
          observedEvidence: { type: 'string' },
          tacticalFix: { type: 'string' },
        },
      },
    },
  },
};

export const GROWTH_IDEAS_JSON_SCHEMA = {
  type: 'object',
  required: ['ideas'],
  properties: {
    ideas: {
      type: 'array',
      items: {
        type: 'object',
        required: [
          'titleVariants',
          'thumbnailConcept',
          'hookScript',
          'subStrategy',
          'impactScore',
          'effortScore',
        ],
        properties: {
          titleVariants: {
            type: 'array',
            items: {
              type: 'object',
              required: ['title', 'curiosityGap', 'estimatedCtrBoost'],
              properties: {
                title: { type: 'string' },
                curiosityGap: { type: 'string' },
                estimatedCtrBoost: { type: 'string' },
              },
            },
          },
          thumbnailConcept: { type: 'string' },
          hookScript: { type: 'string' },
          subStrategy: { type: 'string' },
          impactScore: { type: 'integer', minimum: 1, maximum: 10 },
          effortScore: { type: 'integer', minimum: 1, maximum: 10 },
        },
      },
    },
  },
};

/**
 * 中国对外投资（ODI）全维度合规可视化判断系统 — 快捷场景预设与敏感行业目录（规则基准 2026.12）
 * 严格对应 docs/规则逻辑真值表与边界规范.md 第六节 6 组预设金标准及 NDRC49-CAT（发改外资〔2018〕251 号）9 项敏感行业。
 * 纯静态 UMD 双环境封装，支持浏览器 <script> 离线加载与 Node require() 单测。
 */
(function (root, factory) {
  var data = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = data;
  } else {
    root.ODI_PRESETS = data;
    root.ODI_SENSITIVE_INDUSTRY_OPTIONS = data.SENSITIVE_INDUSTRY_OPTIONS;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var SENSITIVE_INDUSTRY_OPTIONS = [
    {
      value: 'weapons',
      label: '武器装备的研制生产维修',
      note: '发改外资〔2018〕251 号第 1 项，须国家发改委核准，同步核查禁止类及安全审查'
    },
    {
      value: 'cross_border_water',
      label: '跨境水资源的开发利用',
      note: '发改外资〔2018〕251 号第 2 项，须国家发改委核准，常涉影响多国利益'
    },
    {
      value: 'news_media',
      label: '新闻传媒',
      note: '发改外资〔2018〕251 号第 3 项，须国家发改委核准'
    },
    {
      value: 'real_estate',
      label: '房地产',
      note: '发改外资〔2018〕251 号第 4 项（宏观调控限制行业），须国家发改委核准'
    },
    {
      value: 'hotel',
      label: '酒店',
      note: '发改外资〔2018〕251 号第 4 项（宏观调控限制行业），须国家发改委核准'
    },
    {
      value: 'cinema',
      label: '影城',
      note: '发改外资〔2018〕251 号第 4 项（宏观调控限制行业），须国家发改委核准'
    },
    {
      value: 'entertainment',
      label: '娱乐业',
      note: '发改外资〔2018〕251 号第 4 项（宏观调控限制行业），须国家发改委核准'
    },
    {
      value: 'sports_club',
      label: '体育俱乐部',
      note: '发改外资〔2018〕251 号第 4 项（宏观调控限制行业），须国家发改委核准'
    },
    {
      value: 'offshore_pe_platform',
      label: '在境外设立无具体实业项目的股权投资基金或投资平台',
      note: '发改外资〔2018〕251 号第 4 项（无实业境外基金/平台），须国家发改委核准'
    }
  ];

  var PRESETS = [
    {
      id: 'preset_1',
      label: '地方民企非敏感出海',
      description: '地方民企出海新设/并购（< 3 亿美元、非敏感）',
      input: {
        investorType: 'private_or_fdi',
        transactionType: 'direct_new_or_ma',
        amountTier: 'under_300m',
        amountUsdWan: 2000,
        industryCategory: 'general',
        sensitiveIndustryTags: [],
        securityFlags: {
          nationalSecurity: false,
          techExportControl: false,
          importantData: false
        },
        destinationType: 'general',
        sensitiveDestReason: 'none',
        fundingMode: 'domestic_fx_or_rmb',
        details: {
          firstTierChanged: true,
          mofcomCertChanged: false,
          ndrcMajorChanged: false,
          alreadyInvestedWithoutReg: false,
          deFactoControl: false,
          changeSubType: 'none'
        }
      }
    },
    {
      id: 'preset_2',
      label: '央企大额海外并购',
      description: '大额/央企海外并购（≥ 3 亿美元、非敏感）',
      input: {
        investorType: 'central_soe',
        transactionType: 'direct_new_or_ma',
        amountTier: 'gte_300m',
        amountUsdWan: 35000,
        industryCategory: 'general',
        sensitiveIndustryTags: [],
        securityFlags: {
          nationalSecurity: false,
          techExportControl: false,
          importantData: false
        },
        destinationType: 'general',
        sensitiveDestReason: 'none',
        fundingMode: 'domestic_fx_or_rmb',
        details: {
          firstTierChanged: true,
          mofcomCertChanged: false,
          ndrcMajorChanged: false,
          alreadyInvestedWithoutReg: false,
          deFactoControl: false,
          changeSubType: 'none'
        }
      }
    },
    {
      id: 'preset_3',
      label: '敏感国别与敏感行业',
      description: '敏感国家（未建交）/敏感行业项目（双核准与安审技术红线）',
      input: {
        investorType: 'local_soe',
        transactionType: 'direct_new_or_ma',
        amountTier: 'under_300m',
        amountUsdWan: 5000,
        industryCategory: 'sensitive',
        sensitiveIndustryTags: ['real_estate', 'offshore_pe_platform'],
        securityFlags: {
          nationalSecurity: true,
          techExportControl: true,
          importantData: false
        },
        destinationType: 'sensitive',
        sensitiveDestReason: 'no_diplomatic_ties',
        fundingMode: 'domestic_fx_or_rmb',
        details: {
          firstTierChanged: true,
          mofcomCertChanged: false,
          ndrcMajorChanged: false,
          alreadyInvestedWithoutReg: false,
          deFactoControl: false,
          changeSubType: 'none'
        }
      }
    },
    {
      id: 'preset_4',
      label: '境外利润再投资(49号令)',
      description: '受控境外子公司留存利润再投资（49 号令取消 3 亿美元门槛，实施前 ≥10 工作日报告）',
      input: {
        investorType: 'private_or_fdi',
        transactionType: 'offshore_reinvestment',
        amountTier: 'under_300m',
        amountUsdWan: 8000,
        industryCategory: 'general',
        sensitiveIndustryTags: [],
        securityFlags: {
          nationalSecurity: false,
          techExportControl: false,
          importantData: false
        },
        destinationType: 'general',
        sensitiveDestReason: 'none',
        fundingMode: 'offshore_funds',
        details: {
          firstTierChanged: false,
          mofcomCertChanged: false,
          ndrcMajorChanged: false,
          alreadyInvestedWithoutReg: false,
          deFactoControl: true,
          changeSubType: 'none'
        }
      }
    },
    {
      id: 'preset_5',
      label: '内部下层无偿划转',
      description: '集团内部境外下层股权无偿划转（第一层不变、确认无新取得权益与证照变更）',
      input: {
        investorType: 'private_or_fdi',
        transactionType: 'internal_restructure',
        amountTier: 'zero',
        amountUsdWan: 0,
        industryCategory: 'general',
        sensitiveIndustryTags: [],
        securityFlags: {
          nationalSecurity: false,
          techExportControl: false,
          importantData: false
        },
        destinationType: 'general',
        sensitiveDestReason: 'none',
        fundingMode: 'zero_consideration',
        details: {
          firstTierChanged: false,
          mofcomCertChanged: false,
          ndrcMajorChanged: false,
          alreadyInvestedWithoutReg: false,
          deFactoControl: false,
          changeSubType: 'none'
        }
      }
    },
    {
      id: 'preset_6',
      label: '居民个人红筹SPV',
      description: '境内居民个人以境内权益设第一层红筹 SPV 拟返程投资（49 号令 × 37 号文交叉重点）',
      input: {
        investorType: 'resident_individual',
        transactionType: 'round_trip_spv',
        amountTier: 'under_300m',
        amountUsdWan: 500,
        industryCategory: 'general',
        sensitiveIndustryTags: [],
        securityFlags: {
          nationalSecurity: false,
          techExportControl: false,
          importantData: false
        },
        destinationType: 'general',
        sensitiveDestReason: 'none',
        fundingMode: 'domestic_non_cash',
        details: {
          firstTierChanged: true,
          mofcomCertChanged: false,
          ndrcMajorChanged: false,
          alreadyInvestedWithoutReg: false,
          deFactoControl: true,
          changeSubType: 'none'
        }
      }
    }
  ];

  PRESETS.PRESETS = PRESETS;
  PRESETS.SENSITIVE_INDUSTRY_OPTIONS = SENSITIVE_INDUSTRY_OPTIONS;

  return PRESETS;
});

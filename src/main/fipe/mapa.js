/* eslint-disable @typescript-eslint/explicit-function-return-type -- código copiado do app Estoque FIPE */
// Tabela curada de casamentos (copiada do app Estoque FIPE). Chave = texto
// exato do campo Modelo do Bravos.
// null: nunca decidir sozinho. [marca, ...modelos]: candidatos; o filtro por
// ano tem que deixar um só.
const B = { HONDA:25, FIAT:21, RENAULT:48, VW:59, HYUNDAI:26, JEEP:29, CHEV:23,
            PEUGEOT:44, CITROEN:13, TOYOTA:56, NISSAN:43, MMC:41, KIA:31, SUZUKI:55 };

export default {
  // --- Volkswagen ---
  'VW/TCROSS HL TSI':                     [B.VW, 10375],
  'VW/T CROSS HL TSI':                    [B.VW, 10375],
  'VW/ T CROSS HL TSI':                   [B.VW, 10375],
  'VW/TCROSS CL TSI':                     [B.VW, 10374],
  'VW/T CROSS TSI':                       [B.VW, 10373],
  'VW/TCROSS TSI':                        [B.VW, 10373],
  'VW/T CROSS SENSE TSI':                 [B.VW, 10376],
  'VW/NIVUS HL TSI':                      [B.VW, 9151],
  'VW/NIVUS HL TSI AD':                   [B.VW, 9151],
  'VW/NIVUS CL TSI':                      [B.VW, 9150],
  'VW/NIVUS GTS':                         [B.VW, 11462],
  '(importado) I/VW TAOS HL TSI':         [B.VW, 9530],
  '(importado) I/VW TAOS CL TSI':         [B.VW, 9529],
  '(importado) I/VW/ TAOS CL TSI AE':     [B.VW, 9529],
  '(importado) I/VW TIGUAN ALLSPACE RL':  [B.VW, 10892, 8302],   // R-Line 300 TSI vs 350 TSI 4x4
  '(importado) I/VW AMAROK V6 EXTREME':   [B.VW, 8532],
  '(importado) I/VW JETTA GLI':           [B.VW, 8717],
  'VW/TERA MPI':                          [B.VW, 11467],
  'VW/ POLO GTS AD':                      [B.VW, 8996],
  'VW/POLO TRACK MA':                     [B.VW, 10176],
  'VW/POLO HL AB':                        [B.VW, 10110, 8069],
  'VW/VIRTUS HL AC':                      [B.VW, 8186],
  'VW/SAVEIRO CS RB MF':                  [B.VW, 10141, 7566],   // Robust cabine simples 16V vs 8V
  'VW/FOX XTREME MB':                     [B.VW, 8113, 4668],
  'VW/POLO MA':                           null,  // sem versao: MPI/TSI/Comfort/High/Sense
  'VW/POLO MF':                           null,  // sem versao
  'VW/FOX 1.0 GII':                       null,  // 3p vs 5p indefinido

  // --- Honda ---
  'HONDA/ CITY TOURING':                  [B.HONDA, 9678],
  'HONDA/CITY TOURING':                   [B.HONDA, 9678],
  'HONDA/ CITY HATCH TOURING':            [B.HONDA, 9733],
  'HONDA/HR-V ADVANCE':                   [B.HONDA, 10216],
  '(importado) I/HONDA CR-V LX':          null,  // LX 2WD Mec vs Aut indefinido

  // --- Fiat ---
  'FIAT/ FASTBACK TURBO 270':             [B.FIAT, 10103],
  'FIAT/FASTBACK AUDACE':                 [B.FIAT, 10101, 11262],
  '(importado) I/FIAT CRONOS PREC 1.3 AT':[B.FIAT, 10394],
  'FIAT/ STRADA FREEDOM CS13':            [B.FIAT, 9110],
  'FIAT/ARGO TREKKING 1.3':               [B.FIAT, 8690, 10393],
  'FIAT/ PULSE MT':                       [B.FIAT, 9648],
  'FIAT/MOBI LIKE':                       [B.FIAT, 7540],
  'FIAT/PULSE DRIVE AT':                  null,  // Drive 1.0 Turbo Aut vs Drive 1.3 Aut
  'FIAT/DUCATO CARGO':                    null,  // Curto/Medio/Maxi indefinido

  // --- Renault ---
  'RENAULT/SANDERO SEDITION':             [B.RENAULT, 9667],
  'RENAULT/KARDIAN TECH AT':              [B.RENAULT, 10992],

  // --- Hyundai ---
  'HYUNDAI/ CRETA1TA LIMITED':            [B.HYUNDAI, 9602],
  'HYUNDAI/CRETA1TA NLINE':               [B.HYUNDAI, 9855],
  'HYUNDAI/ CRETA1TF NLINE':              [B.HYUNDAI, 9855, 11874],
  'HYUNDAI/ HB20 10M LIMITED':            [B.HYUNDAI, 9909],
  'HYUNDAI HB20 10M VISION':              [B.HYUNDAI, 8855],
  'HYUNDAI/HB20 1.0M COMFOR':             [B.HYUNDAI, 6205, 9906],
  'HYUNDAI/ HB2010TA COMFORT':            [B.HYUNDAI, 9907],

  // --- Jeep ---
  'JEEP/RENEGADE S T2704X4T':             [B.JEEP, 9746],
  'JEEP/COMPASS LONGITUDE F':             [B.JEEP, 7759],
  'JEEP/COMPASS LONG TF':                 [B.JEEP, 9457],
  'JEEP/RENEGADE LGTD T270':              [B.JEEP, 9745, 11953],
  'JEEP/RENEGADE LIMITED AT':             [B.JEEP, 8056, 8057],  // 1.8 flex vs 2.0 diesel

  // --- Chevrolet ---
  'CHEVROLET ONIX 1.4 MT ACT':            [B.CHEV, 7690],
  'CHEV/ONIX 10TAT RS':                   [B.CHEV, 9211],
  'CHEV/ONIX PLUS 10TAT LTZ':             [B.CHEV, 8827],
  'CHEV ONIX 10TAT PR1':                  [B.CHEV, 8894],
  'CHEV/TRACKER T A LT':                  [B.CHEV, 9046, 7792, 7428],
  'CHEV TRACKER T A LT':                  [B.CHEV, 9046, 7792, 7428],
  '(importado) I/CHEV TRACKER PREMIER':   [B.CHEV, 8124, 9230, 9048],
  'CHEV/ ONIX 10MT HB':                   null,  // sem versao (LS/LT/PRO/base)

  // --- Peugeot ---
  '(importado) I/PEUGEOT 208 LIKE MT':    [B.PEUGEOT, 9852, 9235],
  '(importado) I/PEUGEOT 208 STYLE T200': [B.PEUGEOT, 10800],
  '(importado) I/PEUGEOT 208 STYLE MT':   [B.PEUGEOT, 9853],
  '(importado) I/PEUGEOT 208 ACTIVE AT1': [B.PEUGEOT, 9200, 11627],
  '(importado) I/PEUGEOT 2008 ALLU T200': [B.PEUGEOT, 11117, 11703],
  'PEUGEOT/2008 ALLURE EAT6':             [B.PEUGEOT, 7201],

  // --- Citroen ---
  'CITROEN/ C4CACTUS LIVE A':             [B.CITROEN, 9191],
  'CITROEN/C3 AIRCROSS SH':               [B.CITROEN, 11786],
  'CITROEN/C3 FEEL 1.0':                  [B.CITROEN, 10091],
  'CITROEN/C3 LIVE PK 1.0':               [B.CITROEN, 10097],
  'CITROEN/C3 PTECH M  TEND':             [B.CITROEN, 7587],
  'CITROEN/C3 EXCLUSIVE A':               [B.CITROEN, 6152, 9346],

  // --- Outros ---
  'TOYOTA COROLLA XEI 20':                [B.TOYOTA, 5194],
  'NISSAN/ KAIT ADVANCE CVT':             [B.NISSAN, 11917],
  'MMC/ECLIPSE CR HPES AWD':              [B.MMC, 11761],
  '(importado) I/KIA SPORTAGE TMHEV EXP': [B.KIA, 10834, 10063],

  // --- Sem marca na planilha (ja marcados "conferir modelo" na base) ---
  'VIRTUS 1.0 200 TSI H':                 null,
  '(importado) I/SUZUKI JYMNY SIE 4YOUM': null,
  'TRACKER 12T A PR':                     null,
  'ONIX 10MT LT2':                        null,
  'YARIS HA XS 15CNT':                    null,
  'nan':                                  null,
};

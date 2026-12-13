'use strict';

const PROVIDERS = [
  { id: 'cloudflare', name: 'Cloudflare', short: 'CF', className: 'cloudflare', addresses: ['1.1.1.1', '1.0.0.1'] },
  { id: 'google', name: 'Google', short: 'G', className: 'google', addresses: ['8.8.8.8', '8.8.4.4'] },
  { id: 'quad9', name: 'Quad9', short: 'Q9', className: 'quad9', addresses: ['9.9.9.9', '149.112.112.112'] },
  { id: 'opendns', name: 'OpenDNS', short: 'OD', className: 'opendns', addresses: ['208.67.222.222', '208.67.220.220'] },
  { id: 'adguard', name: 'AdGuard', short: 'AG', className: 'adguard', addresses: ['94.140.14.14', '94.140.15.15'] },
  { id: 'yandex', name: 'Яндекс DNS', short: 'Я', className: 'yandex', addresses: ['77.88.8.8', '77.88.8.1'] },
  { id: 'cleanbrowsing', name: 'CleanBrowsing', short: 'CB', className: 'cleanbrowsing', addresses: ['185.228.168.9', '185.228.169.9'] },
  { id: 'comodo', name: 'Comodo', short: 'CS', className: 'comodo', addresses: ['8.26.56.26', '8.20.247.20'] },
];

const TRANSLATIONS = {
  ru: {
    documentTitle: 'DNS Pulse — проверка DNS-серверов',
    metaDescription: 'Проверка ICMP ping и скорости ответа DNS-серверов.',
    brandLabel: 'DNS Pulse — главная',
    versionTitle: 'Версия приложения',
    localDiagnostic: 'Локальная диагностика',
    privacyCaption: 'DNS, ICMP и проверка внешнего IP · без аналитики',
    languageLabel: 'Язык интерфейса',
    languageRussian: 'Русский',
    languageEnglish: 'Английский',
    heroEyebrow: 'СЕТЕВАЯ ДИАГНОСТИКА',
    heroTitleFirst: 'Найдите DNS,',
    heroTitleSecond: 'который отвечает быстрее.',
    heroDescription: 'Проверяйте задержку популярных DNS-серверов, добавляйте свои адреса и сравнивайте результаты в одном месте.',
    ipCardAria: 'Внешний и локальные IP-адреса устройства',
    ipCardLabel: 'IP-адреса устройства',
    ipAutoTitle: 'Определяется автоматически',
    ipDetecting: 'Определяем адреса…',
    publicIpLabel: 'Внешний IP',
    publicIpSource: 'Запрос к api64.ipify.org; сервис увидит ваш IP',
    publicIpLoading: 'Определяем…',
    publicIpUnavailable: 'Не удалось определить',
    localAddressesLabel: 'Локальные IP',
    settingsKicker: 'ПАРАМЕТРЫ ИЗМЕРЕНИЯ',
    settingsTitle: 'Настройте тест под свою сеть',
    settingsSaved: 'Автосохранение включено',
    resetSettings: 'Сбросить',
    fieldDomain: 'Домен для запроса',
    domainHint: 'Домен, который будем запрашивать',
    fieldRecordType: 'Тип DNS-записи',
    recordA: 'A · IPv4-адрес',
    recordAAAA: 'AAAA · IPv6-адрес',
    recordMX: 'MX · почтовый сервер',
    recordTXT: 'TXT · текстовая запись',
    recordCNAME: 'CNAME · псевдоним',
    recordNS: 'NS · DNS-сервер',
    recordHint: 'Запись в DNS-запросе',
    fieldAttempts: 'Измерений на сервер',
    attemptOne: '1 запрос',
    attemptThree: '3 запроса · среднее',
    attemptFive: '5 запросов · среднее',
    attemptsHint: 'Повторы повышают точность',
    fieldTimeout: 'Таймаут ответа',
    timeoutOne: '1 секунда',
    timeoutTwo: '2 секунды',
    timeoutThree: '3 секунды',
    timeoutFive: '5 секунд',
    timeoutHint: 'Ожидание каждого ответа',
    fieldMode: 'Что измерять',
    modeBoth: 'DNS + ICMP ping',
    modeDns: 'Только DNS-запрос',
    modePing: 'Только ICMP ping',
    modeHint: 'Можно отключить ICMP',
    fieldConcurrency: 'Параллельно серверов',
    concurrencyOne: '1 · последовательно',
    concurrencyFour: '4 сервера',
    concurrencyEight: '8 серверов',
    concurrencySixteen: '16 серверов',
    concurrencyHint: 'Нагрузка и скорость скана',
    fieldAutoInterval: 'Автопроверка',
    intervalThirty: 'Каждые 30 секунд',
    intervalSixty: 'Каждую минуту',
    intervalOneTwenty: 'Каждые 2 минуты',
    intervalThreeHundred: 'Каждые 5 минут',
    intervalHint: 'Интервал повторного теста',
    settingsNote: 'Параметры применяются при следующем запуске теста и сохраняются на устройстве.',
    summaryDomainMissing: 'домен не задан',
    modeBothShort: 'DNS + ICMP',
    modeDnsShort: 'только DNS',
    modePingShort: 'только ICMP',
    secondsShort: 'с',
    autoOffShort: 'автотест выкл.',
    summarySettings: '{record} · {domain} · {attempts} · {timeout} с · {mode} · {concurrency} параллельно{interval}',
    workspaceAria: 'Проверка DNS-серверов',
    serverListKicker: 'ВЫБОР ЦЕЛЕВЫХ DNS-СЕРВЕРОВ',
    serversTitle: 'Серверы для проверки',
    selectAll: 'Выбрать все',
    deselectAll: 'Снять выбор',
    selectedCount: '{count} выбрано',
    selectedDnsCount: 'Выбрано {count}',
    noServersSelected: 'Выберите серверы',
    maxServersLabel: 'Лимит — 32 адреса',
    runTest: 'Проверить серверы',
    popularDns: 'Популярные DNS',
    chooseProviders: 'Выберите провайдеров',
    popularDnsAria: 'Популярные DNS-провайдеры',
    customAddresses: 'Свои адреса',
    customHint: 'IP или домен · порт 53',
    customPlaceholder: 'Например: 4.2.2.1\ndns.example.net',
    customInputNote: 'Можно несколько: через запятую или с новой строки',
    addCustom: 'Добавить',
    customServer: 'Пользовательский',
    customInitials: 'Мой',
    customResolving: 'определяем IP…',
    ipNotFound: 'IP не найден',
    customAdded: 'добавлен',
    removeAddressAria: 'Удалить {address}',
    removeTitle: 'Удалить',
    autoRunEnabled: 'Автопроверка включена',
    autoRunEveryMinute: 'Повторять каждую минуту',
    autoRunDisabled: 'Автопроверка выключена',
    intervalLabelSeconds: 'каждые {count} секунд',
    intervalLabelMinute: 'каждую минуту',
    intervalLabelTwoMinutes: 'каждые 2 минуты',
    intervalLabelFiveMinutes: 'каждые 5 минут',
    repeatEvery: 'Повторять {interval}',
    autoRunManualOnly: 'Только по кнопке «Проверить»',
    scanInitial: 'Первый тест начнётся автоматически',
    tipImportant: 'Важно:',
    tipPing: 'ICMP ping может блокироваться самим сервером. Для сравнения DNS используйте показатель',
    tipDns: ' — время ответа на реальный запрос к порту 53.',
    resultsKicker: 'СРАВНЕНИЕ ЗАДЕРЖКИ',
    resultsTitle: 'Результаты теста',
    lastUpdatedInitial: 'Ожидание первого измерения',
    sortAria: 'Изменить сортировку',
    sortDns: 'DNS RTT ↑',
    sortPing: 'ICMP ping ↑',
    exportTitle: 'Скачать CSV',
    exportAria: 'Скачать результаты в CSV',
    statDnsResponded: 'DNS ответили',
    statUdp: 'UDP · порт 53',
    statBestDns: 'Лучший DNS RTT',
    statBestPing: 'Лучший ICMP ping',
    statAverageDns: 'Средний DNS RTT',
    statAverageFoot: 'По ответившим серверам',
    milliseconds: 'мс',
    chartTitle: 'Самые быстрые ответы DNS',
    chartSubtitle: 'Меньше — быстрее · измерение UDP-запросом',
    chartEmptyInitial: 'Диаграмма появится после проверки',
    chartNoDns: 'Нет DNS-ответов для диаграммы',
    chartNeedsDns: 'Включите DNS-запросы, чтобы построить диаграмму',
    chartItemTitle: '{name} · {address} — лучший DNS RTT {time} мс',
    allResults: 'Все результаты',
    tableDescriptionInitial: 'Проверяется 16 DNS-адресов',
    tableLive: 'ОБНОВЛЕНИЕ В РЕАЛЬНОМ ВРЕМЕНИ',
    columnServer: 'DNS-сервер',
    columnIp: 'Определённый IP',
    columnPing: 'ICMP ping',
    columnDnsRtt: 'DNS RTT',
    columnStatus: 'Статус',
    initialResults: 'Начинаем проверку DNS-серверов…',
    footnoteQuery: 'Запрос',
    footnoteFor: 'для',
    footnoteRtt: '. «DNS RTT» — время ответа DNS, ICMP ping — обычный сетевой ping.',
    footerLocal: '— локальный инструмент диагностики сети',
    footerDevice: 'Серверы тестируются с устройства, где запущено приложение',
    selectServersToast: 'Выберите DNS-провайдера или добавьте адрес.',
    maxServersError: 'Можно проверять не более 32 адресов за раз',
    reduceServersToast: 'Сократите список до 32 DNS-адресов.',
    domainRequired: 'Введите домен, для которого проверять DNS-запись.',
    buttonChecking: 'Проверяем…',
    modeBothLabel: 'DNS + ICMP',
    modeDnsLabel: 'только DNS',
    modePingLabel: 'только ICMP',
    scanTestingServers: 'Проверяем {count} · {mode}{repeat}',
    scanAutoRunning: 'Автоматическая проверка…',
    scanRunning: 'Проверяем {recordType} · {domain} · {mode}',
    scanSending: 'Отправляем запросы с заданными параметрами…',
    apiTestFailed: 'Не удалось выполнить проверку.',
    networkFailure: 'Не удалось связаться с локальным сервером приложения.',
    networkNoDnsNoPing: 'Нет ответов ни от DNS по UDP/53, ни от ICMP. Возможно, сеть, VPN или брандмауэр фильтрует эти запросы; это не доказывает, что серверы выключены. В Windows сравните команды nslookup example.com и nslookup example.com 1.1.1.1.',
    networkNoDnsNoPingHttps: 'Нет ответов от DNS по UDP/53 и ICMP, но внешний IP определился через HTTPS. Вероятно, интернет доступен, а сеть, VPN или брандмауэр фильтрует прямые DNS-запросы и ping. В Windows сравните команды nslookup example.com и nslookup example.com 1.1.1.1.',
    networkDnsOnlyBlocked: 'DNS по UDP/53 не ответил, хотя ICMP проходит. Возможно, сеть блокирует прямые DNS-запросы. Сравните команды nslookup example.com и nslookup example.com 1.1.1.1.',
    networkNoDnsReply: 'Нет ответов на прямые DNS-запросы UDP/53. Это не доказывает, что сервер выключен: сеть, VPN или брандмауэр могут фильтровать трафик. Сравните команды nslookup example.com и nslookup example.com 1.1.1.1.',
    networkNoDnsReplyHttps: 'Внешний IP определился через HTTPS, но DNS-запросы по UDP/53 не ответили. Возможно, сеть, VPN или брандмауэр блокирует прямой DNS-трафик. Сравните команды nslookup example.com и nslookup example.com 1.1.1.1.',
    groupNoResponse: 'Нет ответа · {responded}/{total}',
    groupResponses: 'Ответили {responded}/{total}',
    scanError: 'Ошибка проверки',
    dnsRespondedOutcome: 'DNS ответили: {count}',
    icmpModeOutcome: 'режим ICMP',
    scanComplete: 'Проверено {count} · {outcome}',
    lastUpdated: 'Последнее измерение · {time}',
    resultDescription: '{count} · {recordType} {domain}{repeat}',
    settingsChanged: 'Настройки изменены — нажмите «Проверить серверы»',
    scanLimitError: 'Можно проверять не более 32 адресов за раз',
    statusIpNotFound: 'IP не найден',
    statusDnsAvailable: 'DNS доступен',
    statusError: 'ошибка',
    statusDnsError: 'DNS · {error}',
    statusPingOnly: 'Только ping',
    statusPingAvailable: 'Ping доступен',
    statusNotChecked: 'Не проверялся',
    statusNoAnswer: 'Нет ответа',
    statusNoDnsReply: 'Нет DNS-ответа',
    statusNoPingReply: 'Нет ICMP-ответа',
    dnsRequestDisabled: 'DNS-запрос отключён',
    noDnsAnswers: 'Нет DNS-ответов',
    waitingMeasurements: 'Ждём измерения',
    icmpDisabled: 'ICMP ping отключён',
    icmpNoAnswer: 'ICMP не ответил',
    icmpMayBeDisabled: 'Может быть отключён',
    metricNotRun: 'Этот тип измерения не запускался',
    pingUnavailable: 'ping недоступен',
    timeout: 'Таймаут',
    noReply: 'Ответ не получен',
    answer: 'Ответ',
    metricRange: 'Минимум {min} мс, максимум {max} мс.',
    replyCount: 'Ответов {received} из {attempts}. ',
    receivedCount: '{received}/{attempts}',
    getIpFailed: 'Не удалось получить IP.',
    noIpFound: 'IP не найден',
    noInterface: 'активный интерфейс не обнаружен',
    localIpSuffix: 'локальный IP',
    localEnvironment: 'Среда запуска',
    unavailable: 'недоступно',
    localIpFailed: 'Не удалось определить локальный IP',
    resolveFailed: 'Не удалось определить IP.',
    enterServerAddress: 'Введите IP-адрес или доменное имя DNS-сервера.',
    serverLimitToast: 'Можно проверять не более 32 адресов за один запуск; остальные пропущены.',
    tooLongAddress: 'Слишком длинный адрес пропущен: {address}',
    duplicateServers: 'Такие адреса уже добавлены или выбраны.',
    customAddedToast: 'Добавлено: {count}. IP определяются автоматически.',
    resetToast: 'Параметры тестирования сброшены.',
    csvServer: 'DNS-сервер',
    csvAddress: 'Адрес',
    csvResolvedIp: 'Определённый IP',
    csvPingMs: 'ICMP ping, мс',
    csvPingReplies: 'ICMP ответы',
    csvDnsRttMs: 'DNS RTT, мс',
    csvDnsReplies: 'DNS ответы',
    csvQueryDomain: 'Домен запроса',
    csvRecordType: 'Тип DNS-записи',
    csvDnsAnswer: 'DNS ответ',
    csvStatus: 'Статус',
    providerCloudflare: 'Cloudflare',
    providerGoogle: 'Google',
    providerQuad9: 'Quad9',
    providerOpenDns: 'OpenDNS',
    providerAdGuard: 'AdGuard',
    providerYandex: 'Яндекс DNS',
    providerCleanBrowsing: 'CleanBrowsing',
    providerComodo: 'Comodo',
  },
  en: {
    documentTitle: 'DNS Pulse — DNS Server Tester',
    metaDescription: 'Test ICMP ping and DNS server response times.',
    brandLabel: 'DNS Pulse — home',
    versionTitle: 'Application version',
    localDiagnostic: 'Local diagnostics',
    privacyCaption: 'DNS, ICMP and public IP lookup · no analytics',
    languageLabel: 'Interface language',
    languageRussian: 'Russian',
    languageEnglish: 'English',
    heroEyebrow: 'NETWORK DIAGNOSTICS',
    heroTitleFirst: 'Find the DNS',
    heroTitleSecond: 'server that responds fastest.',
    heroDescription: 'Measure popular DNS servers, add your own addresses, and compare results in one place.',
    ipCardAria: 'Public and local device IP addresses',
    ipCardLabel: 'Device IP addresses',
    ipAutoTitle: 'Detected automatically',
    ipDetecting: 'Detecting addresses…',
    publicIpLabel: 'Public IP',
    publicIpSource: 'Lookup via api64.ipify.org; the service sees your IP',
    publicIpLoading: 'Detecting…',
    publicIpUnavailable: 'Could not determine',
    localAddressesLabel: 'Local IP addresses',
    settingsKicker: 'TEST SETTINGS',
    settingsTitle: 'Tune the test for your network',
    settingsSaved: 'Auto-save enabled',
    resetSettings: 'Reset',
    fieldDomain: 'Query domain',
    domainHint: 'Domain to query on each DNS server',
    fieldRecordType: 'DNS record type',
    recordA: 'A · IPv4 address',
    recordAAAA: 'AAAA · IPv6 address',
    recordMX: 'MX · mail server',
    recordTXT: 'TXT · text record',
    recordCNAME: 'CNAME · alias',
    recordNS: 'NS · name server',
    recordHint: 'Record type sent in the DNS query',
    fieldAttempts: 'Measurements per server',
    attemptOne: '1 request',
    attemptThree: '3 requests · average',
    attemptFive: '5 requests · average',
    attemptsHint: 'Repeats improve reliability',
    fieldTimeout: 'Response timeout',
    timeoutOne: '1 second',
    timeoutTwo: '2 seconds',
    timeoutThree: '3 seconds',
    timeoutFive: '5 seconds',
    timeoutHint: 'Maximum wait for each response',
    fieldMode: 'Measurements to run',
    modeBoth: 'DNS + ICMP ping',
    modeDns: 'DNS queries only',
    modePing: 'ICMP ping only',
    modeHint: 'ICMP can be disabled',
    fieldConcurrency: 'Concurrent servers',
    concurrencyOne: '1 · sequential',
    concurrencyFour: '4 servers',
    concurrencyEight: '8 servers',
    concurrencySixteen: '16 servers',
    concurrencyHint: 'Balance scan speed and load',
    fieldAutoInterval: 'Auto-test interval',
    intervalThirty: 'Every 30 seconds',
    intervalSixty: 'Every minute',
    intervalOneTwenty: 'Every 2 minutes',
    intervalThreeHundred: 'Every 5 minutes',
    intervalHint: 'Time between automatic tests',
    settingsNote: 'Settings apply to the next test and are saved on this device.',
    summaryDomainMissing: 'no domain set',
    modeBothShort: 'DNS + ICMP',
    modeDnsShort: 'DNS only',
    modePingShort: 'ICMP only',
    secondsShort: 's',
    autoOffShort: 'auto-test off',
    summarySettings: '{record} · {domain} · {attempts} · {timeout}s · {mode} · {concurrency} at once{interval}',
    workspaceAria: 'DNS server testing',
    serverListKicker: 'DNS SERVER SELECTION',
    serversTitle: 'Servers to test',
    selectAll: 'Select all',
    deselectAll: 'Clear selection',
    selectedCount: '{count} selected',
    selectedDnsCount: '{count} selected',
    noServersSelected: 'Select servers',
    maxServersLabel: 'Limit: 32 addresses',
    runTest: 'Test servers',
    popularDns: 'Popular DNS',
    chooseProviders: 'Choose providers',
    popularDnsAria: 'Popular DNS providers',
    customAddresses: 'Custom servers',
    customHint: 'IP address or domain · port 53',
    customPlaceholder: 'For example: 4.2.2.1\ndns.example.net',
    customInputNote: 'Add several: separate with commas or new lines',
    addCustom: 'Add',
    customServer: 'Custom',
    customInitials: 'MY',
    customResolving: 'resolving IP…',
    ipNotFound: 'IP not found',
    customAdded: 'added',
    removeAddressAria: 'Remove {address}',
    removeTitle: 'Remove',
    autoRunEnabled: 'Auto-test enabled',
    autoRunEveryMinute: 'Repeat every minute',
    autoRunDisabled: 'Auto-test disabled',
    intervalLabelSeconds: 'every {count} seconds',
    intervalLabelMinute: 'every minute',
    intervalLabelTwoMinutes: 'every 2 minutes',
    intervalLabelFiveMinutes: 'every 5 minutes',
    repeatEvery: 'Repeat {interval}',
    autoRunManualOnly: 'Run only when you click “Test servers”',
    scanInitial: 'The first test will start automatically',
    tipImportant: 'Note:',
    tipPing: 'ICMP ping may be blocked by the server. To compare DNS performance, use',
    tipDns: ' — the response time of a real DNS query to port 53.',
    resultsKicker: 'LATENCY COMPARISON',
    resultsTitle: 'Test results',
    lastUpdatedInitial: 'Waiting for the first measurement',
    sortAria: 'Change sorting',
    sortDns: 'DNS RTT ↑',
    sortPing: 'ICMP ping ↑',
    exportTitle: 'Download CSV',
    exportAria: 'Download results as CSV',
    statDnsResponded: 'DNS responses',
    statUdp: 'UDP · port 53',
    statBestDns: 'Best DNS RTT',
    statBestPing: 'Best ICMP ping',
    statAverageDns: 'Average DNS RTT',
    statAverageFoot: 'Across responding servers',
    milliseconds: 'ms',
    chartTitle: 'Fastest DNS responses',
    chartSubtitle: 'Lower is faster · measured with UDP queries',
    chartEmptyInitial: 'The chart will appear after a test',
    chartNoDns: 'No DNS responses to chart',
    chartNeedsDns: 'Enable DNS queries to build this chart',
    chartItemTitle: '{name} · {address} — best DNS RTT {time} ms',
    allResults: 'All results',
    tableDescriptionInitial: 'Testing 16 DNS addresses',
    tableLive: 'LIVE UPDATES',
    columnServer: 'DNS server',
    columnIp: 'Resolved IP',
    columnPing: 'ICMP ping',
    columnDnsRtt: 'DNS RTT',
    columnStatus: 'Status',
    initialResults: 'Starting DNS server test…',
    footnoteQuery: 'Query',
    footnoteFor: 'for',
    footnoteRtt: '. “DNS RTT” is DNS response time; ICMP ping is a standard network ping.',
    footerLocal: '— local network diagnostics tool',
    footerDevice: 'Servers are tested from the device running this app',
    selectServersToast: 'Select a DNS provider or add a server address.',
    maxServersError: 'You can test no more than 32 addresses at once',
    reduceServersToast: 'Reduce the selection to 32 DNS addresses or fewer.',
    domainRequired: 'Enter a domain to query for DNS records.',
    buttonChecking: 'Testing…',
    modeBothLabel: 'DNS + ICMP',
    modeDnsLabel: 'DNS only',
    modePingLabel: 'ICMP only',
    scanTestingServers: 'Testing {count} · {mode}{repeat}',
    scanAutoRunning: 'Automatic test running…',
    scanRunning: 'Testing {recordType} · {domain} · {mode}',
    scanSending: 'Sending requests with the selected settings…',
    apiTestFailed: 'The test could not be completed.',
    networkFailure: 'Could not connect to the local application server.',
    networkNoDnsNoPing: 'No responses came from DNS over UDP/53 or ICMP. The network, VPN, or firewall may be filtering these probes; this does not prove the servers are down. On Windows, compare nslookup example.com with nslookup example.com 1.1.1.1.',
    networkNoDnsNoPingHttps: 'DNS over UDP/53 and ICMP did not respond, but the public IP lookup succeeded over HTTPS. Internet access may be available while the network, VPN, or firewall filters direct DNS and ping. On Windows, compare nslookup example.com with nslookup example.com 1.1.1.1.',
    networkDnsOnlyBlocked: 'DNS over UDP/53 did not respond, although ICMP works. Direct DNS probes may be blocked. Compare nslookup example.com with nslookup example.com 1.1.1.1.',
    networkNoDnsReply: 'No direct DNS replies over UDP/53. This does not prove the server is down: the network, VPN, or firewall may filter this traffic. Compare nslookup example.com with nslookup example.com 1.1.1.1.',
    networkNoDnsReplyHttps: 'The public IP lookup succeeded over HTTPS, but DNS over UDP/53 did not respond. The network, VPN, or firewall may be blocking direct DNS. Compare nslookup example.com with nslookup example.com 1.1.1.1.',
    groupNoResponse: 'No response · {responded}/{total}',
    groupResponses: 'Responded {responded}/{total}',
    scanError: 'Test error',
    dnsRespondedOutcome: 'DNS responses: {count}',
    icmpModeOutcome: 'ICMP mode',
    scanComplete: 'Checked {count} · {outcome}',
    lastUpdated: 'Last measurement · {time}',
    resultDescription: '{count} · {recordType} {domain}{repeat}',
    settingsChanged: 'Settings changed — click “Test servers” to run again',
    scanLimitError: 'You can test no more than 32 addresses at once',
    statusIpNotFound: 'IP not found',
    statusDnsAvailable: 'DNS available',
    statusError: 'error',
    statusDnsError: 'DNS · {error}',
    statusPingOnly: 'Ping only',
    statusPingAvailable: 'Ping available',
    statusNotChecked: 'Not tested',
    statusNoAnswer: 'No response',
    statusNoDnsReply: 'No DNS response',
    statusNoPingReply: 'No ICMP response',
    dnsRequestDisabled: 'DNS query disabled',
    noDnsAnswers: 'No DNS responses',
    waitingMeasurements: 'Waiting for measurements',
    icmpDisabled: 'ICMP ping disabled',
    icmpNoAnswer: 'No ICMP response',
    icmpMayBeDisabled: 'It may be disabled',
    metricNotRun: 'This measurement was not run',
    pingUnavailable: 'ping command unavailable',
    timeout: 'Timed out',
    noReply: 'No response received',
    answer: 'Response',
    metricRange: 'Min {min} ms, max {max} ms.',
    replyCount: '{received} of {attempts} responses. ',
    receivedCount: '{received}/{attempts}',
    getIpFailed: 'Could not retrieve local IP information.',
    noIpFound: 'No IP address found',
    noInterface: 'no active network interface detected',
    localIpSuffix: 'local IP',
    localEnvironment: 'Runtime environment',
    unavailable: 'unavailable',
    localIpFailed: 'Could not detect a local IP address',
    resolveFailed: 'Could not resolve the IP address.',
    enterServerAddress: 'Enter a DNS server IP address or domain name.',
    serverLimitToast: 'Only 32 addresses can be tested at once; the remaining entries were skipped.',
    tooLongAddress: 'Address is too long and was skipped: {address}',
    duplicateServers: 'These addresses are already selected or added.',
    customAddedToast: 'Added: {count}. Resolving IP addresses automatically.',
    resetToast: 'Test settings have been reset.',
    csvServer: 'DNS server',
    csvAddress: 'Address',
    csvResolvedIp: 'Resolved IP',
    csvPingMs: 'ICMP ping, ms',
    csvPingReplies: 'ICMP replies',
    csvDnsRttMs: 'DNS RTT, ms',
    csvDnsReplies: 'DNS replies',
    csvQueryDomain: 'Query domain',
    csvRecordType: 'DNS record type',
    csvDnsAnswer: 'DNS response',
    csvStatus: 'Status',
    providerCloudflare: 'Cloudflare',
    providerGoogle: 'Google',
    providerQuad9: 'Quad9',
    providerOpenDns: 'OpenDNS',
    providerAdGuard: 'AdGuard',
    providerYandex: 'Yandex DNS',
    providerCleanBrowsing: 'CleanBrowsing',
    providerComodo: 'Comodo',
  },
};

const LANGUAGE_STORAGE_KEY = 'dns-pulse-language-v1';

const DEFAULT_SETTINGS = {
  domain: 'example.com',
  recordType: 'A',
  attempts: 1,
  timeoutMs: 2000,
  mode: 'both',
  concurrency: 16,
  intervalSeconds: 60,
  autoRun: true,
};
const SETTINGS_STORAGE_KEY = 'dns-pulse-settings-v1';

const state = {
  selectedProviders: new Set(PROVIDERS.map((provider) => provider.id)),
  customServers: [],
  results: [],
  lastSettings: { ...DEFAULT_SETTINGS },
  sorting: 'dns',
  isTesting: false,
  autoTimer: null,
  toastTimer: null,
  lastTestSignature: null,
  lastTestStatus: '',
  lastTestDuration: '',
  lastCheckedAt: null,
  localInfo: null,
  appVersion: '',
  externalIp: null,
  externalIpChecked: false,
  language: 'ru',
  currentTestAutomatic: false,
};

const elements = {
  providerList: document.getElementById('providerList'),
  selectedCount: document.getElementById('selectedCount'),
  selectAllButton: document.getElementById('selectAllButton'),
  customInput: document.getElementById('customInput'),
  addCustomButton: document.getElementById('addCustomButton'),
  customTags: document.getElementById('customTags'),
  runTestButton: document.getElementById('runTestButton'),
  runTestLabel: document.querySelector('.run-button-label'),
  autoRunToggle: document.getElementById('autoRunToggle'),
  scanIndicator: document.getElementById('scanIndicator'),
  scanStatus: document.getElementById('scanStatus'),
  scanDuration: document.getElementById('scanDuration'),
  localIpList: document.getElementById('localIpList'),
  localHostname: document.getElementById('localHostname'),
  appVersion: document.getElementById('appVersion'),
  externalIpValue: document.getElementById('externalIpValue'),
  lastUpdated: document.getElementById('lastUpdated'),
  respondedStat: document.getElementById('respondedStat'),
  respondedTotal: document.querySelector('.stat-blue .stat-unit'),
  bestDnsStat: document.getElementById('bestDnsStat'),
  bestDnsName: document.getElementById('bestDnsName'),
  bestPingStat: document.getElementById('bestPingStat'),
  bestPingName: document.getElementById('bestPingName'),
  averageDnsStat: document.getElementById('averageDnsStat'),
  latencyChart: document.getElementById('latencyChart'),
  resultsBody: document.getElementById('resultsBody'),
  networkNotice: document.getElementById('networkNotice'),
  tableDescription: document.getElementById('tableDescription'),
  sortButton: document.getElementById('sortButton'),
  exportButton: document.getElementById('exportButton'),
  toast: document.getElementById('toast'),
  queryDomain: document.getElementById('queryDomain'),
  recordType: document.getElementById('recordType'),
  attempts: document.getElementById('attempts'),
  timeoutMs: document.getElementById('timeoutMs'),
  testMode: document.getElementById('testMode'),
  concurrency: document.getElementById('concurrency'),
  autoInterval: document.getElementById('autoInterval'),
  resetSettingsButton: document.getElementById('resetSettingsButton'),
  settingsSummary: document.getElementById('settingsSummary'),
  queryRecordFootnote: document.getElementById('queryRecordFootnote'),
  queryDomainFootnote: document.getElementById('queryDomainFootnote'),
  languageRuButton: document.getElementById('languageRuButton'),
  languageEnButton: document.getElementById('languageEnButton'),
};

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function t(key, values = {}) {
  const template = TRANSLATIONS[state.language]?.[key] ?? TRANSLATIONS.ru[key] ?? key;
  return String(template).replace(/\{([a-zA-Z0-9_]+)\}/g, (_, name) => String(values[name] ?? ''));
}

function translateBackendError(message) {
  if (!message) return message;
  if (/^(failed to fetch|fetch failed)$/i.test(message)) return t('networkFailure');
  if (state.language === 'ru') return message;
  const messages = {
    'Укажите IP-адрес или имя DNS-сервера.': 'Enter a DNS server IP address or host name.',
    'Пустой адрес.': 'The address is empty.',
    'Введите корректный IP-адрес или доменное имя без порта и схемы.': 'Enter a valid IP address or domain name without a port or URL scheme.',
    'Укажите домен для DNS-запроса.': 'Enter a domain for the DNS query.',
    'Введите корректный домен для DNS-запроса.': 'Enter a valid domain for the DNS query.',
    'Выберите поддерживаемый тип DNS-записи.': 'Choose a supported DNS record type.',
    'Количество измерений должно быть 1, 3 или 5.': 'The number of measurements must be 1, 3, or 5.',
    'Таймаут должен быть 1, 2, 3 или 5 секунд.': 'Timeout must be 1, 2, 3, or 5 seconds.',
    'Параллельность должна быть 1, 4, 8 или 16 серверов.': 'Concurrency must be 1, 4, 8, or 16 servers.',
    'Выберите режим DNS, ICMP или DNS + ICMP.': 'Choose DNS, ICMP, or DNS + ICMP mode.',
    'Истекло время ожидания определения IP-адреса.': 'Timed out while resolving the IP address.',
    'Для этого имени не найден IP-адрес.': 'No IP address was found for this name.',
    'Некорректное имя DNS-запроса.': 'Invalid DNS query name.',
    'Не удалось определить IP-адрес DNS-сервера.': 'Could not resolve the DNS server IP address.',
    'Таймаут DNS-запроса': 'DNS query timed out.',
    'Не удалось отправить DNS-запрос': 'Could not send the DNS query.',
    'Не удалось подключиться к DNS-серверу': 'Could not connect to the DNS server.',
    'Утилита ping не найдена': 'The ping utility was not found.',
    'Нет ICMP-ответа': 'No ICMP response.',
  };
  return messages[message] || message;
}

function updateDocumentTitle() {
  const base = t('documentTitle');
  document.title = state.appVersion ? `${base} · v${state.appVersion}` : base;
}

function renderAppVersion() {
  elements.appVersion.textContent = state.appVersion ? `v${state.appVersion}` : 'v…';
  updateDocumentTitle();
}

function renderExternalIp() {
  if (!state.externalIpChecked) {
    elements.externalIpValue.textContent = t('publicIpLoading');
    elements.externalIpValue.title = t('publicIpSource');
    return;
  }
  elements.externalIpValue.textContent = state.externalIp || t('publicIpUnavailable');
  elements.externalIpValue.title = state.externalIp
    ? `${state.externalIp} · ${t('publicIpSource')}`
    : t('publicIpSource');
}

function applyStaticTranslations() {
  document.documentElement.lang = state.language;
  updateDocumentTitle();
  document.querySelectorAll('[data-i18n]').forEach((element) => {
    element.textContent = t(element.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-content]').forEach((element) => {
    element.setAttribute('content', t(element.dataset.i18nContent));
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((element) => {
    element.setAttribute('placeholder', t(element.dataset.i18nPlaceholder));
  });
  document.querySelectorAll('[data-i18n-title]').forEach((element) => {
    element.setAttribute('title', t(element.dataset.i18nTitle));
  });
  document.querySelectorAll('[data-i18n-aria]').forEach((element) => {
    element.setAttribute('aria-label', t(element.dataset.i18nAria));
  });
  renderAppVersion();
  renderExternalIp();
  elements.languageRuButton.classList.toggle('is-active', state.language === 'ru');
  elements.languageEnButton.classList.toggle('is-active', state.language === 'en');
  elements.languageRuButton.setAttribute('aria-pressed', String(state.language === 'ru'));
  elements.languageEnButton.setAttribute('aria-pressed', String(state.language === 'en'));
}

function restoreLanguage() {
  try {
    state.language = localStorage.getItem(LANGUAGE_STORAGE_KEY) === 'en' ? 'en' : 'ru';
  } catch {
    state.language = 'ru';
  }
  applyStaticTranslations();
}

function setLanguage(language) {
  const nextLanguage = language === 'en' ? 'en' : 'ru';
  if (nextLanguage === state.language) return;
  state.language = nextLanguage;
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, state.language);
  } catch {
    // Language selection remains active for this session if storage is unavailable.
  }
  applyStaticTranslations();
  updateSettingsSummary();
  renderProviders();
  renderCustomTags();
  updateSelectedCount();
  configureAutoRun();
  renderLocalInfo();
  if (state.isTesting) {
    const settings = readSettings();
    const mode = getModeLabel(settings.mode);
    setScanState('running', state.currentTestAutomatic
      ? t('scanAutoRunning')
      : t('scanRunning', { recordType: settings.recordType, domain: settings.domain, mode }));
  } else if (state.results.length) {
    renderResults();
    state.lastTestStatus = getCompletionStatus();
    updateLastUpdated();
    elements.tableDescription.textContent = getResultsDescription();
    if (getTestSignature() === state.lastTestSignature) setScanState('done', state.lastTestStatus, state.lastTestDuration);
    else markSettingsChanged();
  }
}

function readSettings() {
  return {
    domain: elements.queryDomain.value.trim(),
    recordType: elements.recordType.value,
    attempts: Number(elements.attempts.value),
    timeoutMs: Number(elements.timeoutMs.value),
    mode: elements.testMode.value,
    concurrency: Number(elements.concurrency.value),
    intervalSeconds: Number(elements.autoInterval.value),
    autoRun: elements.autoRunToggle.checked,
  };
}

function readApiSettings(settings = readSettings()) {
  return {
    domain: settings.domain,
    recordType: settings.recordType,
    attempts: settings.attempts,
    timeoutMs: settings.timeoutMs,
    mode: settings.mode,
    concurrency: settings.concurrency,
  };
}

function getTestSignature(servers = getSelectedServers(), settings = readSettings()) {
  return JSON.stringify({ servers, settings: readApiSettings(settings) });
}

function restoreSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) || '{}');
    if (typeof saved.domain === 'string' && saved.domain.length <= 253) elements.queryDomain.value = saved.domain;
    const mappings = [
      [elements.recordType, 'recordType'],
      [elements.attempts, 'attempts'],
      [elements.timeoutMs, 'timeoutMs'],
      [elements.testMode, 'mode'],
      [elements.concurrency, 'concurrency'],
      [elements.autoInterval, 'intervalSeconds'],
    ];
    for (const [select, key] of mappings) {
      const value = String(saved[key] ?? '');
      if (Array.from(select.options).some((option) => option.value === value)) select.value = value;
    }
    if (typeof saved.autoRun === 'boolean') elements.autoRunToggle.checked = saved.autoRun;
  } catch {
    // Defaults remain selected if local storage is blocked or corrupted.
  }
  updateSettingsSummary();
}

function updateSettingsSummary() {
  const settings = readSettings();
  const attempts = `${settings.attempts} ${pluralize(settings.attempts, 'измерение', 'измерения', 'измерений', 'measurement', 'measurements')}`;
  const interval = settings.autoRun ? ` · ${settings.intervalSeconds} ${t('secondsShort')}` : ` · ${t('autoOffShort')}`;
  const domain = settings.domain || t('summaryDomainMissing');
  elements.settingsSummary.textContent = t('summarySettings', {
    record: settings.recordType,
    domain,
    attempts,
    timeout: settings.timeoutMs / 1000,
    mode: getModeLabel(settings.mode),
    concurrency: settings.concurrency,
    interval,
  });
  elements.queryRecordFootnote.textContent = settings.recordType;
  elements.queryDomainFootnote.textContent = domain;
}

function saveSettings({ resetAutoTimer = false } = {}) {
  const settings = readSettings();
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // The app remains usable when browser storage is unavailable.
  }
  updateSettingsSummary();
  if (resetAutoTimer) configureAutoRun();
  markSettingsChanged();
}

function getSelectedServers() {
  const servers = [];
  for (const provider of PROVIDERS) {
    if (!state.selectedProviders.has(provider.id)) continue;
    for (const address of provider.addresses) servers.push({ name: provider.name, address });
  }
  for (const item of state.customServers) servers.push({ name: item.name, address: item.address });
  const seen = new Set();
  return servers.filter((server) => {
    const key = server.address.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function renderProviders() {
  elements.providerList.innerHTML = PROVIDERS.map((provider) => {
    const selected = state.selectedProviders.has(provider.id);
    return `<div class="provider-card${selected ? ' is-selected' : ''}">
      <label class="provider-label" for="provider-${provider.id}">
        <input id="provider-${provider.id}" type="checkbox" data-provider="${provider.id}" ${selected ? 'checked' : ''}>
        <span class="provider-check" aria-hidden="true"></span>
        <span class="provider-monogram provider-${provider.className}">${escapeHtml(provider.short)}</span>
        <span class="provider-copy"><strong>${escapeHtml(getProviderName(provider))}</strong><small>${provider.addresses.map(escapeHtml).join(' · ')}</small></span>
        <span class="provider-count">${provider.addresses.length}</span>
      </label>
    </div>`;
  }).join('');

  elements.providerList.querySelectorAll('input[data-provider]').forEach((checkbox) => {
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) state.selectedProviders.add(checkbox.dataset.provider);
      else state.selectedProviders.delete(checkbox.dataset.provider);
      checkbox.closest('.provider-card').classList.toggle('is-selected', checkbox.checked);
      updateSelectedCount();
      markSettingsChanged();
    });
  });
}

function renderCustomTags() {
  elements.customTags.innerHTML = state.customServers.map((item, index) => {
    const hint = item.resolving ? t('customResolving') : (item.ip ? `→ ${item.ip}` : (item.error ? t('ipNotFound') : t('customAdded')));
    const hasError = Boolean(item.error);
    const removeLabel = t('removeAddressAria', { address: item.address });
    return `<span class="custom-tag" title="${escapeHtml(item.address)}${item.ip ? ` → ${escapeHtml(item.ip)}` : ''}">
      <span class="custom-tag-text">${escapeHtml(item.address)}</span>
      <small${hasError ? ' class="dns-error"' : ''}>${escapeHtml(hint)}</small>
      <button class="remove-tag" type="button" data-remove-custom="${index}" aria-label="${escapeHtml(removeLabel)}" title="${escapeHtml(t('removeTitle'))}">×</button>
    </span>`;
  }).join('');
  elements.customTags.querySelectorAll('[data-remove-custom]').forEach((button) => {
    button.addEventListener('click', () => {
      state.customServers.splice(Number(button.dataset.removeCustom), 1);
      renderCustomTags();
      updateSelectedCount();
      markSettingsChanged();
    });
  });
}

function updateSelectedCount() {
  const count = getSelectedServers().length;
  const exceedsLimit = count > 32;
  const addresses = `${count} ${pluralize(count, 'адрес', 'адреса', 'адресов', 'address', 'addresses')}`;
  const dnsAddresses = `${count} ${pluralize(count, 'DNS-адрес', 'DNS-адреса', 'DNS-адресов', 'DNS address', 'DNS addresses')}`;
  elements.selectedCount.textContent = t('selectedCount', { count: addresses });
  if (!state.results.length && !state.isTesting) {
    elements.tableDescription.textContent = t('selectedDnsCount', { count: dnsAddresses });
  }
  elements.runTestButton.disabled = count === 0 || exceedsLimit || state.isTesting;
  if (!state.isTesting) {
    elements.runTestLabel.textContent = count === 0 ? t('noServersSelected') : (exceedsLimit ? t('maxServersLabel') : t('runTest'));
  }
  elements.selectAllButton.textContent = state.selectedProviders.size === PROVIDERS.length ? t('deselectAll') : t('selectAll');
}

function pluralize(value, one, few, many, englishOne, englishMany) {
  if (state.language === 'en') return Number(value) === 1 ? englishOne : englishMany;
  const mod10 = value % 10;
  const mod100 = value % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

function getModeLabel(mode) {
  if (mode === 'dns') return t('modeDnsLabel');
  if (mode === 'ping') return t('modePingLabel');
  return t('modeBothLabel');
}

function getProviderName(provider) {
  const keys = {
    cloudflare: 'providerCloudflare',
    google: 'providerGoogle',
    quad9: 'providerQuad9',
    opendns: 'providerOpenDns',
    adguard: 'providerAdGuard',
    yandex: 'providerYandex',
    cleanbrowsing: 'providerCleanBrowsing',
    comodo: 'providerComodo',
  };
  return t(keys[provider.id] || 'customServer');
}

function markSettingsChanged() {
  if (!state.results.length || state.isTesting || !state.lastTestSignature) return;
  if (getTestSignature() === state.lastTestSignature) {
    if (state.lastTestStatus) setScanState('done', state.lastTestStatus, state.lastTestDuration);
    return;
  }
  if (getSelectedServers().length > 32) {
    setScanState('error', t('scanLimitError'));
    return;
  }
  elements.scanIndicator.className = 'scan-indicator';
  elements.scanStatus.textContent = t('settingsChanged');
  elements.scanDuration.textContent = '';
}

function showToast(message, isError = false) {
  clearTimeout(state.toastTimer);
  elements.toast.textContent = message;
  elements.toast.classList.toggle('is-error', isError);
  elements.toast.classList.add('is-visible');
  state.toastTimer = setTimeout(() => elements.toast.classList.remove('is-visible'), 3400);
}

function formatMs(value, digits = 1) {
  if (!Number.isFinite(Number(value))) return '—';
  const number = Number(value);
  const precision = number >= 100 ? 0 : (number >= 10 ? 1 : digits);
  return number.toFixed(precision).replace(/\.0$/, '');
}

function formatDate(value) {
  const date = value ? new Date(value) : new Date();
  const locale = state.language === 'ru' ? 'ru-RU' : 'en-US';
  return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(date);
}

function getResultProvider(result) {
  return PROVIDERS.find((provider) => provider.addresses.includes(result.address)) || null;
}

function getLocalizedResultName(result) {
  if (result.name === 'Пользовательский' || result.name === 'Custom') return t('customServer');
  const provider = getResultProvider(result);
  return provider ? getProviderName(provider) : (result.name || t('customServer'));
}

function getProviderInitials(name, address) {
  if (name === 'Пользовательский' || name === 'Custom') return t('customInitials');
  const provider = getResultProvider({ address });
  return provider ? provider.short : t('customInitials');
}

function resultStatus(result) {
  if (result.error) return { className: 'status-offline', label: t('statusIpNotFound') };
  const dnsTested = Boolean(result.dns?.tested);
  const pingTested = Boolean(result.ping?.tested);
  if (dnsTested && result.dns?.responded && result.dns?.rcode === 0) return { className: 'status-online', label: t('statusDnsAvailable') };
  if (dnsTested && result.dns?.responded) return { className: 'status-partial', label: t('statusDnsError', { error: result.dns.rcodeName || t('statusError') }) };
  if (pingTested && result.ping?.reachable) return { className: dnsTested ? 'status-partial' : 'status-online', label: dnsTested ? t('statusPingOnly') : t('statusPingAvailable') };
  if (!dnsTested && !pingTested) return { className: 'status-pending', label: t('statusNotChecked') };
  return { className: 'status-offline', label: dnsTested && pingTested ? t('statusNoAnswer') : (dnsTested ? t('statusNoDnsReply') : t('statusNoPingReply')) };
}

function sortedResults(results = state.results) {
  const key = state.sorting;
  return [...results].sort((a, b) => {
    const aValue = key === 'dns' ? a.dns?.ms : a.ping?.ms;
    const bValue = key === 'dns' ? b.dns?.ms : b.ping?.ms;
    const aUsable = Number.isFinite(aValue) && (key === 'dns' ? (a.dns?.tested && a.dns?.responded) : (a.ping?.tested && a.ping?.reachable));
    const bUsable = Number.isFinite(bValue) && (key === 'dns' ? (b.dns?.tested && b.dns?.responded) : (b.ping?.tested && b.ping?.reachable));
    if (aUsable && bUsable) return aValue - bValue;
    if (aUsable) return -1;
    if (bUsable) return 1;
    return a.address.localeCompare(b.address);
  });
}

function groupResultsByProvider(results) {
  const groups = [];
  const groupedProviders = new Map();
  for (const result of results) {
    const provider = getResultProvider(result);
    if (!provider) {
      groups.push({ provider: null, results: [result] });
      continue;
    }
    let group = groupedProviders.get(provider.id);
    if (!group) {
      group = { provider, results: [] };
      groupedProviders.set(provider.id, group);
      groups.push(group);
    }
    group.results.push(result);
  }
  return groups;
}

function getCompletionStatus() {
  const dnsTested = state.lastSettings.mode !== 'ping';
  const responded = state.results.filter((result) => result.dns?.tested && result.dns?.responded).length;
  const outcome = dnsTested ? t('dnsRespondedOutcome', { count: responded }) : t('icmpModeOutcome');
  return t('scanComplete', { count: state.results.length, outcome });
}

function getResultsDescription() {
  const count = state.results.length;
  const serverCount = `${count} ${pluralize(count, 'сервер проверен', 'сервера проверено', 'серверов проверено', 'server checked', 'servers checked')}`;
  const repeat = state.lastSettings.attempts > 1
    ? ` · ${state.lastSettings.attempts} ${pluralize(state.lastSettings.attempts, 'измерение', 'измерения', 'измерений', 'measurement', 'measurements')}`
    : '';
  return t('resultDescription', {
    count: serverCount,
    recordType: state.lastSettings.recordType,
    domain: state.lastSettings.domain,
    repeat,
  });
}

function updateLastUpdated() {
  elements.lastUpdated.textContent = state.lastCheckedAt
    ? t('lastUpdated', { time: formatDate(state.lastCheckedAt) })
    : t('lastUpdatedInitial');
}

function renderStats() {
  const count = state.results.length;
  const dnsTested = state.lastSettings.mode !== 'ping';
  const pingTested = state.lastSettings.mode !== 'dns';
  const dnsResponded = state.results.filter((result) => result.dns?.tested && result.dns?.responded);
  const pings = state.results.filter((result) => result.ping?.tested && result.ping?.reachable && Number.isFinite(result.ping.ms));
  const dnsWithTime = dnsResponded.filter((result) => Number.isFinite(result.dns.ms));
  const bestDns = dnsWithTime.reduce((best, result) => !best || result.dns.ms < best.dns.ms ? result : best, null);
  const bestPing = pings.reduce((best, result) => !best || result.ping.ms < best.ping.ms ? result : best, null);
  const average = dnsWithTime.length
    ? dnsWithTime.reduce((sum, result) => sum + result.dns.ms, 0) / dnsWithTime.length
    : null;

  elements.respondedStat.textContent = dnsTested ? String(dnsResponded.length) : '—';
  elements.respondedTotal.textContent = dnsTested ? `/ ${count}` : '/ —';
  elements.bestDnsStat.textContent = dnsTested && bestDns ? formatMs(bestDns.dns.ms) : '—';
  elements.bestDnsName.textContent = !dnsTested
    ? t('dnsRequestDisabled')
    : (bestDns ? `${getLocalizedResultName(bestDns)} · ${bestDns.address}` : (count ? t('noDnsAnswers') : t('waitingMeasurements')));
  elements.bestPingStat.textContent = pingTested && bestPing ? formatMs(bestPing.ping.ms) : '—';
  elements.bestPingName.textContent = !pingTested
    ? t('icmpDisabled')
    : (bestPing ? `${getLocalizedResultName(bestPing)} · ${bestPing.address}` : (count ? t('icmpNoAnswer') : t('icmpMayBeDisabled')));
  elements.averageDnsStat.textContent = !dnsTested || average === null ? '—' : formatMs(average);
  renderChart(dnsWithTime);
}

function renderChart(results) {
  if (!results.length) {
    const message = state.lastSettings.mode === 'ping' ? t('chartNeedsDns') : t('chartNoDns');
    elements.latencyChart.innerHTML = `<div class="chart-empty"><span class="empty-pulse"></span>${escapeHtml(message)}</div>`;
    return;
  }
  const fastestByProvider = groupResultsByProvider(results).map((group) => {
    const fastest = [...group.results].sort((a, b) => a.dns.ms - b.dns.ms)[0];
    return { ...group, fastest };
  }).sort((a, b) => a.fastest.dns.ms - b.fastest.dns.ms).slice(0, 6);
  const max = Math.max(...fastestByProvider.map((group) => group.fastest.dns.ms), 1);
  elements.latencyChart.innerHTML = fastestByProvider.map((group) => {
    const name = group.provider ? getProviderName(group.provider) : getLocalizedResultName(group.fastest);
    const addresses = group.results.map((result) => result.address).join(' · ');
    const label = `${name} · ${addresses}`;
    const width = Math.max(3, Math.round((group.fastest.dns.ms / max) * 100));
    const title = t('chartItemTitle', { name, address: addresses, time: formatMs(group.fastest.dns.ms) });
    return `<div class="chart-item" title="${escapeHtml(title)}">
      <div class="chart-item-top"><span class="chart-name">${escapeHtml(label)}</span><span class="chart-value">${formatMs(group.fastest.dns.ms)}</span></div>
      <div class="chart-track"><div class="chart-fill" style="width:${width}%"></div></div>
    </div>`;
  }).join('');
}

function formatMetric(metric, kind) {
  if (!metric?.tested) return { text: '—', className: 'latency-muted', title: t('metricNotRun') };
  const responded = kind === 'dns' ? metric.responded : metric.reachable;
  if (!responded) {
    const text = kind === 'ping' && metric.error === 'Утилита ping не найдена' ? t('pingUnavailable') : t('timeout');
    return { text, className: 'latency-muted', title: translateBackendError(metric.error) || t('noReply') };
  }
  const time = metric.display
    ? metric.display.replace(/\s*(?:ms|мс)$/i, ` ${t('milliseconds')}`)
    : (Number.isFinite(metric.ms) ? `${formatMs(metric.ms)} ${t('milliseconds')}` : t('answer'));
  const attempts = Number(metric.attempts) || 1;
  const hasReplyCount = Number.isInteger(metric.replies);
  const replyCount = hasReplyCount ? metric.replies : 0;
  const text = attempts > 1 && hasReplyCount ? `${time} · ${t('receivedCount', { received: replyCount, attempts })}` : time;
  const range = Number.isFinite(metric.minMs) && Number.isFinite(metric.maxMs)
    ? t('metricRange', { min: formatMs(metric.minMs), max: formatMs(metric.maxMs) })
    : '';
  return {
    text,
    className: kind === 'dns' ? (metric.rcode === 0 ? 'dns-good' : 'dns-error') : '',
    title: `${attempts > 1 ? t('replyCount', { received: replyCount, attempts }) : ''}${range}`.trim() || t('answer'),
  };
}

function renderStackedCell(results, formatter) {
  const items = results.map((result) => {
    const value = formatter(result);
    const detail = value.title ? `${result.address} · ${value.title}` : result.address;
    return `<span class="result-stack-item ${escapeHtml(value.className || '')}" title="${escapeHtml(detail)}">${escapeHtml(value.text)}</span>`;
  });
  return results.length > 1 ? `<div class="result-stack">${items.join('')}</div>` : items[0];
}

function getGroupedStatus(results) {
  if (results.length === 1) return resultStatus(results[0]);
  const statuses = results.map(resultStatus);
  const responded = results.filter((result) => result.dns?.responded || result.ping?.reachable).length;
  const className = statuses.every((status) => status.className === 'status-offline')
    ? 'status-offline'
    : (statuses.every((status) => status.className === 'status-online') ? 'status-online' : 'status-partial');
  const label = responded === 0
    ? t('groupNoResponse', { responded, total: results.length })
    : t('groupResponses', { responded, total: results.length });
  const title = results.map((result, index) => `${result.address}: ${statuses[index].label}`).join('\n');
  return { className, label, title };
}

function renderTable() {
  if (!state.results.length) {
    elements.resultsBody.innerHTML = `<tr class="empty-row"><td colspan="5"><span class="empty-state-icon">↗</span><span>${escapeHtml(t('initialResults'))}</span></td></tr>`;
    return;
  }
  const rows = groupResultsByProvider(sortedResults()).map(({ provider, results }) => {
    const first = results[0];
    const initials = provider ? provider.short : getProviderInitials(first.name, first.address);
    const name = provider ? getProviderName(provider) : getLocalizedResultName(first);
    const addresses = results.map((result) => result.address).join(' · ');
    const status = getGroupedStatus(results);
    const ipCell = renderStackedCell(results, (result) => ({ text: result.ip || '—', title: '' }));
    const pingCell = renderStackedCell(results, (result) => formatMetric(result.ping, 'ping'));
    const dnsCell = renderStackedCell(results, (result) => formatMetric(result.dns, 'dns'));
    return `<tr>
      <td><div class="server-cell"><span class="server-mark">${escapeHtml(initials)}</span><span class="server-name-copy"><strong>${escapeHtml(name)}</strong><small class="group-addresses" title="${escapeHtml(addresses)}">${escapeHtml(addresses)}</small></span></div></td>
      <td class="ip-cell">${ipCell}</td>
      <td class="latency-cell">${pingCell}</td>
      <td class="latency-cell">${dnsCell}</td>
      <td><span class="status-badge ${status.className}" title="${escapeHtml(status.title || status.label)}">${escapeHtml(status.label)}</span></td>
    </tr>`;
  });
  elements.resultsBody.innerHTML = rows.join('');
}

function renderResults() {
  renderStats();
  renderTable();
  renderNetworkNotice();
  elements.exportButton.disabled = state.results.length === 0;
  elements.sortButton.querySelector('span').textContent = state.sorting === 'dns' ? t('sortDns') : t('sortPing');
}

function renderNetworkNotice() {
  const dnsResults = state.results.filter((result) => result.dns?.tested);
  const dnsResponded = dnsResults.some((result) => result.dns?.responded);
  if (!dnsResults.length || dnsResponded) {
    elements.networkNotice.hidden = true;
    elements.networkNotice.textContent = '';
    return;
  }

  const pingResults = state.results.filter((result) => result.ping?.tested);
  const pingToolAvailable = pingResults.some((result) => result.ping.error !== 'Утилита ping не найдена');
  const pingResponded = pingResults.some((result) => result.ping?.reachable);
  const message = pingResponded
    ? t('networkDnsOnlyBlocked')
    : (pingToolAvailable && pingResults.length
      ? t(state.externalIp ? 'networkNoDnsNoPingHttps' : 'networkNoDnsNoPing')
      : t(state.externalIp ? 'networkNoDnsReplyHttps' : 'networkNoDnsReply'));
  elements.networkNotice.textContent = message;
  elements.networkNotice.hidden = false;
}

function setScanState(kind, text, duration = '') {
  elements.scanIndicator.className = `scan-indicator${kind === 'running' ? ' is-running' : kind === 'done' ? ' is-done' : kind === 'error' ? ' is-error' : ''}`;
  elements.scanStatus.textContent = text;
  elements.scanDuration.textContent = duration;
}

async function runTest({ automatic = false } = {}) {
  if (state.isTesting) return;
  const servers = getSelectedServers();
  const settings = readSettings();
  if (!servers.length) {
    showToast(t('selectServersToast'), true);
    return;
  }
  if (servers.length > 32) {
    setScanState('error', t('maxServersError'));
    showToast(t('reduceServersToast'), true);
    return;
  }
  if (!settings.domain) {
    elements.queryDomain.setAttribute('aria-invalid', 'true');
    showToast(t('domainRequired'), true);
    elements.queryDomain.focus();
    return;
  }
  elements.queryDomain.removeAttribute('aria-invalid');

  state.isTesting = true;
  state.currentTestAutomatic = automatic;
  elements.networkNotice.hidden = true;
  elements.runTestButton.disabled = true;
  elements.runTestLabel.textContent = t('buttonChecking');
  const modeLabel = getModeLabel(settings.mode);
  const repeatLabel = settings.attempts > 1
    ? ` · ${settings.attempts} ${pluralize(settings.attempts, 'измерение', 'измерения', 'измерений', 'measurement', 'measurements')}`
    : '';
  const serverCount = `${servers.length} ${pluralize(servers.length, 'сервер', 'сервера', 'серверов', 'server', 'servers')}`;
  const testSignature = getTestSignature(servers, settings);
  let completed = false;
  elements.tableDescription.textContent = t('scanTestingServers', { count: serverCount, mode: modeLabel, repeat: repeatLabel });
  setScanState('running', automatic
    ? t('scanAutoRunning')
    : t('scanRunning', { recordType: settings.recordType, domain: settings.domain, mode: modeLabel }));
  elements.resultsBody.innerHTML = `<tr class="empty-row"><td colspan="5"><span class="empty-state-icon">↗</span><span>${escapeHtml(t('scanSending'))}</span></td></tr>`;

  try {
    const response = await fetch('/api/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ servers, settings: readApiSettings(settings) }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || t('apiTestFailed'));
    state.results = data.results || [];
    state.lastSettings = { ...settings, ...(data.settings || {}) };
    state.lastTestSignature = testSignature;
    state.lastCheckedAt = data.checkedAt || new Date().toISOString();
    completed = true;
    renderResults();
    state.lastTestStatus = getCompletionStatus();
    state.lastTestDuration = Number.isFinite(data.durationMs)
      ? `${(data.durationMs / 1000).toFixed(1)} ${t('secondsShort')}`
      : '';
    setScanState('done', state.lastTestStatus, state.lastTestDuration);
    updateLastUpdated();
    elements.tableDescription.textContent = getResultsDescription();
  } catch (error) {
    const message = translateBackendError(error.message) || t('apiTestFailed');
    setScanState('error', t('scanError'), '');
    if (/домен|domain/i.test(error.message)) {
      elements.queryDomain.setAttribute('aria-invalid', 'true');
      elements.queryDomain.focus();
    }
    showToast(message, true);
    elements.resultsBody.innerHTML = `<tr class="empty-row"><td colspan="5"><span class="empty-state-icon">!</span><span>${escapeHtml(message || t('apiTestFailed'))}</span></td></tr>`;
  } finally {
    state.isTesting = false;
    state.currentTestAutomatic = false;
    updateSelectedCount();
    if (completed) markSettingsChanged();
  }
}

function getIntervalLabel(seconds) {
  if (seconds === 60) return t('intervalLabelMinute');
  if (seconds === 120) return t('intervalLabelTwoMinutes');
  if (seconds === 300) return t('intervalLabelFiveMinutes');
  return t('intervalLabelSeconds', { count: seconds });
}

function configureAutoRun() {
  if (state.autoTimer) clearInterval(state.autoTimer);
  state.autoTimer = null;
  const copy = document.querySelector('.auto-copy');
  if (elements.autoRunToggle.checked) {
    const interval = Number(elements.autoInterval.value) || DEFAULT_SETTINGS.intervalSeconds;
    state.autoTimer = setInterval(() => runTest({ automatic: true }), interval * 1000);
    copy.innerHTML = `<strong>${escapeHtml(t('autoRunEnabled'))}</strong><small>${escapeHtml(t('repeatEvery', { interval: getIntervalLabel(interval) }))}</small>`;
  } else {
    copy.innerHTML = `<strong>${escapeHtml(t('autoRunDisabled'))}</strong><small>${escapeHtml(t('autoRunManualOnly'))}</small>`;
  }
}

function renderLocalInfo() {
  state.appVersion = typeof state.localInfo?.version === 'string' ? state.localInfo.version : '';
  renderAppVersion();
  if (!state.localInfo) {
    elements.localIpList.innerHTML = '<span class="ip-skeleton"></span>';
    elements.localHostname.textContent = t('ipDetecting');
    return;
  }
  if (state.localInfo.error) {
    elements.localIpList.innerHTML = `<span class="ip-address-chip">${escapeHtml(t('unavailable'))}</span>`;
    elements.localHostname.textContent = t('localIpFailed');
    return;
  }
  const addresses = state.localInfo.localAddresses || [];
  if (addresses.length) {
    elements.localIpList.innerHTML = addresses.map((item) => `<span class="ip-address-chip" title="${escapeHtml(item.interface || '')} · ${escapeHtml(item.family)}">${escapeHtml(item.address)}</span>`).join('');
    elements.localHostname.textContent = `${state.localInfo.hostname || t('localEnvironment')} · ${t('localIpSuffix')}`;
  } else {
    elements.localIpList.innerHTML = `<span class="ip-address-chip">${escapeHtml(t('noIpFound'))}</span>`;
    elements.localHostname.textContent = `${state.localInfo.hostname || t('localEnvironment')} · ${t('noInterface')}`;
  }
}

async function loadLocalInfo() {
  try {
    const response = await fetch('/api/info');
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || t('getIpFailed'));
    state.localInfo = data;
  } catch {
    state.localInfo = { error: true };
  }
  renderLocalInfo();
}

async function loadExternalIp() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const response = await fetch('https://api64.ipify.org?format=json', {
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
    });
    if (!response.ok) throw new Error('Public IP lookup failed.');
    const data = await response.json();
    const address = typeof data?.ip === 'string' ? data.ip.trim() : '';
    if (!address || address.length > 45 || !/^[0-9a-f:.]+$/i.test(address)) {
      throw new Error('Public IP response was invalid.');
    }
    state.externalIp = address;
  } catch {
    state.externalIp = null;
  } finally {
    clearTimeout(timer);
    state.externalIpChecked = true;
    renderExternalIp();
    if (state.results.length) renderNetworkNotice();
  }
}

async function resolveCustomServers(items) {
  const candidates = items.filter((item) => item && item.address);
  if (!candidates.length) return;
  try {
    const response = await fetch('/api/resolve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ servers: candidates.map((item) => ({ name: item.name, address: item.address })) }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Не удалось определить IP.');
    for (const resolved of data.items || []) {
      const item = state.customServers.find((candidate) => candidate.address.toLowerCase() === resolved.address.toLowerCase());
      if (!item) continue;
      item.resolving = false;
      item.ip = resolved.ip;
      item.error = resolved.error;
    }
    renderCustomTags();
  } catch {
    for (const item of candidates) {
      const current = state.customServers.find((candidate) => candidate.address.toLowerCase() === item.address.toLowerCase());
      if (current) {
        current.resolving = false;
        current.error = 'Не удалось определить IP';
      }
    }
    renderCustomTags();
  }
}

function addCustomServers() {
  const addresses = elements.customInput.value.split(/[\s,;]+/).map((value) => value.trim()).filter(Boolean);
  if (!addresses.length) {
    showToast(t('enterServerAddress'), true);
    elements.customInput.focus();
    return;
  }

  const currentCount = getSelectedServers().length;
  const existing = new Set([
    ...getSelectedServers().map((server) => server.address.toLowerCase()),
    ...state.customServers.map((server) => server.address.toLowerCase()),
  ]);
  const added = [];
  const invalid = [];
  let remaining = Math.max(0, 32 - currentCount);
  let limitReached = false;
  for (const address of addresses) {
    if (existing.has(address.toLowerCase())) continue;
    if (address.length > 253) {
      invalid.push(address);
      continue;
    }
    if (remaining === 0) {
      limitReached = true;
      continue;
    }
    existing.add(address.toLowerCase());
    const entry = { name: 'Пользовательский', address, ip: null, resolving: true, error: null };
    state.customServers.push(entry);
    added.push(entry);
    remaining -= 1;
  }

  elements.customInput.value = '';
  renderCustomTags();
  updateSelectedCount();
  markSettingsChanged();
  if (added.length) resolveCustomServers(added);
  if (limitReached) showToast(t('serverLimitToast'), true);
  else if (invalid.length) showToast(t('tooLongAddress', { address: invalid[0] }), true);
  else if (!added.length) showToast(t('duplicateServers'), false);
  else {
    const addedCount = `${added.length} ${pluralize(added.length, 'адрес', 'адреса', 'адресов', 'address', 'addresses')}`;
    showToast(t('customAddedToast', { count: addedCount }));
  }
}

function downloadCsv() {
  if (!state.results.length) return;
  const columns = [
    t('csvServer'), t('csvAddress'), t('csvResolvedIp'), t('csvPingMs'), t('csvPingReplies'),
    t('csvDnsRttMs'), t('csvDnsReplies'), t('csvQueryDomain'), t('csvRecordType'), t('csvDnsAnswer'), t('csvStatus'),
  ];
  const responseCount = (metric) => {
    if (!metric?.tested) return '';
    if (!Number.isInteger(metric.replies)) return '≥1';
    return `${metric.replies}/${metric.attempts || 1}`;
  };
  const rows = state.results.map((result) => {
    const status = resultStatus(result).label;
    return [
      getLocalizedResultName(result),
      result.address,
      result.ip || '',
      result.ping?.reachable && Number.isFinite(result.ping.ms) ? result.ping.ms : '',
      responseCount(result.ping),
      result.dns?.responded && Number.isFinite(result.dns.ms) ? result.dns.ms : '',
      responseCount(result.dns),
      state.lastSettings.domain,
      state.lastSettings.recordType,
      result.dns?.rcodeName || (result.dns?.tested ? translateBackendError(result.dns.error) || '' : ''),
      status,
    ];
  });
  const csv = [columns, ...rows].map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(';')).join('\r\n');
  const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `dns-pulse-${new Date().toISOString().replace(/[:.]/g, '-')}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}

function bindEvents() {
  elements.selectAllButton.addEventListener('click', () => {
    if (state.selectedProviders.size === PROVIDERS.length) state.selectedProviders.clear();
    else for (const provider of PROVIDERS) state.selectedProviders.add(provider.id);
    renderProviders();
    updateSelectedCount();
    markSettingsChanged();
  });
  elements.addCustomButton.addEventListener('click', addCustomServers);
  elements.customInput.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') addCustomServers();
  });
  elements.runTestButton.addEventListener('click', () => runTest());
  elements.autoRunToggle.addEventListener('change', () => saveSettings({ resetAutoTimer: true }));
  const settingInputs = [elements.recordType, elements.attempts, elements.timeoutMs, elements.testMode, elements.concurrency];
  settingInputs.forEach((input) => input.addEventListener('change', () => saveSettings()));
  elements.autoInterval.addEventListener('change', () => saveSettings({ resetAutoTimer: true }));
  elements.queryDomain.addEventListener('input', () => {
    elements.queryDomain.removeAttribute('aria-invalid');
    saveSettings();
  });
  elements.queryDomain.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') runTest();
  });
  elements.resetSettingsButton.addEventListener('click', () => {
    elements.queryDomain.value = DEFAULT_SETTINGS.domain;
    elements.recordType.value = DEFAULT_SETTINGS.recordType;
    elements.attempts.value = String(DEFAULT_SETTINGS.attempts);
    elements.timeoutMs.value = String(DEFAULT_SETTINGS.timeoutMs);
    elements.testMode.value = DEFAULT_SETTINGS.mode;
    elements.concurrency.value = String(DEFAULT_SETTINGS.concurrency);
    elements.autoInterval.value = String(DEFAULT_SETTINGS.intervalSeconds);
    elements.autoRunToggle.checked = DEFAULT_SETTINGS.autoRun;
    elements.queryDomain.removeAttribute('aria-invalid');
    saveSettings({ resetAutoTimer: true });
    showToast(t('resetToast'));
  });
  elements.sortButton.addEventListener('click', () => {
    state.sorting = state.sorting === 'dns' ? 'ping' : 'dns';
    renderTable();
    elements.sortButton.querySelector('span').textContent = state.sorting === 'dns' ? t('sortDns') : t('sortPing');
  });
  elements.exportButton.addEventListener('click', downloadCsv);
  elements.languageRuButton.addEventListener('click', () => setLanguage('ru'));
  elements.languageEnButton.addEventListener('click', () => setLanguage('en'));
}

function start() {
  restoreLanguage();
  restoreSettings();
  renderProviders();
  renderCustomTags();
  bindEvents();
  updateSelectedCount();
  configureAutoRun();
  loadLocalInfo();
  loadExternalIp();
  runTest();
}

start();

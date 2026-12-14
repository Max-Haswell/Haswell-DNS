'use strict';

const PROVIDERS = [
  { id: 'cloudflare', name: 'Cloudflare', short: 'CF', icon: 'cloudflare', addresses: ['1.1.1.1', '1.0.0.1'], addressesV6: ['2606:4700:4700::1111', '2606:4700:4700::1001'], dohUrl: 'https://cloudflare-dns.com/dns-query', dotHostname: 'one.one.one.one' },
  { id: 'cloudflare-threat', name: 'Cloudflare · security', nameRu: 'Cloudflare · защита от вредоносных сайтов', nameEn: 'Cloudflare · malware protection', short: 'CF', icon: 'cloudflare', addresses: ['1.1.1.2', '1.0.0.2'], addressesV6: ['2606:4700:4700::1112', '2606:4700:4700::1002'], dohUrl: 'https://security.cloudflare-dns.com/dns-query', dotHostname: 'security.cloudflare-dns.com' },
  { id: 'cloudflare-family', name: 'Cloudflare · family', nameRu: 'Cloudflare · семейный фильтр', nameEn: 'Cloudflare · family filter', short: 'CF', icon: 'cloudflare', addresses: ['1.1.1.3', '1.0.0.3'], addressesV6: ['2606:4700:4700::1113', '2606:4700:4700::1003'], dohUrl: 'https://family.cloudflare-dns.com/dns-query', dotHostname: 'family.cloudflare-dns.com' },
  { id: 'google', name: 'Google', short: 'G', icon: 'google', addresses: ['8.8.8.8', '8.8.4.4'], addressesV6: ['2001:4860:4860::8888', '2001:4860:4860::8844'], dohUrl: 'https://dns.google/dns-query', dotHostname: 'dns.google' },
  { id: 'quad9', name: 'Quad9', short: 'Q9', icon: 'quad9', addresses: ['9.9.9.9', '149.112.112.112'], addressesV6: ['2620:fe::fe', '2620:fe::9'], dohUrl: 'https://dns.quad9.net/dns-query', dotHostname: 'dns.quad9.net' },
  { id: 'opendns', name: 'OpenDNS', short: 'OD', icon: 'opendns', addresses: ['208.67.222.222', '208.67.220.220'], addressesV6: ['2620:119:35::35', '2620:119:53::53'], dohUrl: 'https://dns.opendns.com/dns-query', dotHostname: 'dns.opendns.com' },
  { id: 'opendns-family', name: 'OpenDNS · FamilyShield', nameRu: 'OpenDNS · FamilyShield', nameEn: 'OpenDNS · FamilyShield', short: 'OD', icon: 'opendns', addresses: ['208.67.222.123', '208.67.220.123'], addressesV6: ['2620:119:35::123', '2620:119:53::123'], dohUrl: 'https://familyshield.opendns.com/dns-query', dotHostname: 'familyshield.opendns.com' },
  { id: 'adguard', name: 'AdGuard', short: 'AG', icon: 'adguard', addresses: ['94.140.14.14', '94.140.15.15'], addressesV6: ['2a10:50c0::ad1:ff', '2a10:50c0::ad2:ff'], dohUrl: 'https://dns.adguard-dns.com/dns-query', dotHostname: 'dns.adguard-dns.com' },
  { id: 'adguard-unfiltered', name: 'AdGuard · unfiltered', nameRu: 'AdGuard · без фильтрации', nameEn: 'AdGuard · unfiltered', short: 'AG', icon: 'adguard', addresses: ['94.140.14.140', '94.140.14.141'], addressesV6: ['2a10:50c0::1:ff', '2a10:50c0::2:ff'], dohUrl: 'https://unfiltered.adguard-dns.com/dns-query', dotHostname: 'unfiltered.adguard-dns.com' },
  { id: 'adguard-family', name: 'AdGuard · family', nameRu: 'AdGuard · семейная защита', nameEn: 'AdGuard · family protection', short: 'AG', icon: 'adguard', addresses: ['94.140.14.15', '94.140.15.16'], addressesV6: ['2a10:50c0::bad1:ff', '2a10:50c0::bad2:ff'], dohUrl: 'https://family.adguard-dns.com/dns-query', dotHostname: 'family.adguard-dns.com' },
  { id: 'yandex', name: 'Яндекс DNS', short: 'Я', icon: 'yandex', addresses: ['77.88.8.8', '77.88.8.1'], addressesV6: ['2a02:6b8::feed:0ff', '2a02:6b8:0:1::feed:0ff'], dohUrl: 'https://common.dot.dns.yandex.net/dns-query', dotHostname: 'common.dot.dns.yandex.net' },
  { id: 'yandex-safe', name: 'Яндекс DNS · Safe', nameRu: 'Яндекс DNS · безопасный режим', nameEn: 'Yandex DNS · Safe mode', short: 'Я', icon: 'yandex', addresses: ['77.88.8.88', '77.88.8.2'], addressesV6: ['2a02:6b8::feed:bad', '2a02:6b8:0:1::feed:bad'], dohUrl: 'https://safe.dot.dns.yandex.net/dns-query', dotHostname: 'safe.dot.dns.yandex.net' },
  { id: 'yandex-family', name: 'Яндекс DNS · Family', nameRu: 'Яндекс DNS · семейный режим', nameEn: 'Yandex DNS · Family mode', short: 'Я', icon: 'yandex', addresses: ['77.88.8.3', '77.88.8.7'], addressesV6: ['2a02:6b8::feed:a11', '2a02:6b8:0:1::feed:a11'], dohUrl: 'https://family.dot.dns.yandex.net/dns-query', dotHostname: 'family.dot.dns.yandex.net' },
  { id: 'cleanbrowsing', name: 'CleanBrowsing', short: 'CB', icon: 'cleanbrowsing', addresses: ['185.228.168.9', '185.228.169.9'], addressesV6: ['2a0d:2a00:1::2', '2a0d:2a00:2::2'], dohUrl: 'https://doh.cleanbrowsing.org/doh/security-filter/', dotHostname: 'security-filter-dns.cleanbrowsing.org' },
  { id: 'cleanbrowsing-family', name: 'CleanBrowsing · family', nameRu: 'CleanBrowsing · семейный фильтр', nameEn: 'CleanBrowsing · family filter', short: 'CB', icon: 'cleanbrowsing', addresses: ['185.228.168.168', '185.228.169.168'], addressesV6: ['2a0d:2a00:1::', '2a0d:2a00:2::'], dohUrl: 'https://doh.cleanbrowsing.org/doh/family-filter/', dotHostname: 'family-filter-dns.cleanbrowsing.org' },
  { id: 'cleanbrowsing-adult', name: 'CleanBrowsing · adult', nameRu: 'CleanBrowsing · фильтр контента для взрослых', nameEn: 'CleanBrowsing · adult filter', short: 'CB', icon: 'cleanbrowsing', addresses: ['185.228.168.10', '185.228.169.11'], addressesV6: ['2a0d:2a00:1::1', '2a0d:2a00:2::1'], dohUrl: 'https://doh.cleanbrowsing.org/doh/adult-filter/', dotHostname: 'adult-filter-dns.cleanbrowsing.org' },
  { id: 'comodo', name: 'Comodo', short: 'CS', icon: 'comodo', addresses: ['8.26.56.26', '8.20.247.20'], dohUrl: null, dotHostname: null },
  { id: 'comss-one', name: 'Comss.one DNS', nameRu: 'Comss.one DNS', nameEn: 'Comss.one DNS', short: 'CO', icon: 'comss', addresses: ['dns.comss.one'], dohUrl: 'https://dns.comss.one/dns-query', dotHostname: 'dns.comss.one' },
  { id: 'gcore', name: 'Gcore Public DNS', nameRu: 'Gcore Public DNS', nameEn: 'Gcore Public DNS', short: 'GC', icon: 'gcore', addresses: ['95.85.95.85', '2.56.220.2'], addressesV6: ['2a03:90c0:999d::1', '2a03:90c0:9992::1'], dohUrl: null, dotHostname: null },
  { id: 'controld', name: 'Control D · unfiltered', nameRu: 'Control D · без фильтрации', nameEn: 'Control D · unfiltered', short: 'CD', icon: 'controld', addresses: ['76.76.2.0', '76.76.10.0'], addressesV6: ['2606:1a40::', '2606:1a40:1::'], dohUrl: 'https://freedns.controld.com/p0', dotHostname: 'p0.freedns.controld.com' },
  { id: 'controld-uncensored', name: 'Control D · uncensored', nameRu: 'Control D · обход DNS-блокировок', nameEn: 'Control D · uncensored', short: 'CD', icon: 'controld', addresses: ['76.76.2.5', '76.76.10.5'], addressesV6: ['2606:1a40::5', '2606:1a40:1::5'], dohUrl: 'https://freedns.controld.com/uncensored', dotHostname: 'uncensored.freedns.controld.com' },
  { id: 'controld-malware', name: 'Control D · malware', nameRu: 'Control D · блокировка вредоносных сайтов', nameEn: 'Control D · malware blocking', short: 'CD', icon: 'controld', addresses: ['76.76.2.1', '76.76.10.1'], addressesV6: ['2606:1a40::1', '2606:1a40:1::1'], dohUrl: 'https://freedns.controld.com/p1', dotHostname: 'p1.freedns.controld.com' },
  { id: 'controld-ads', name: 'Control D · Ads & Tracking', nameRu: 'Control D · реклама и трекеры', nameEn: 'Control D · Ads & Tracking', short: 'CD', icon: 'controld', addresses: ['76.76.2.2', '76.76.10.2'], addressesV6: ['2606:1a40::2', '2606:1a40:1::2'], dohUrl: 'https://freedns.controld.com/p2', dotHostname: 'p2.freedns.controld.com' },
  { id: 'controld-social', name: 'Control D · social filter', nameRu: 'Control D · фильтр соцсетей', nameEn: 'Control D · social filter', short: 'CD', icon: 'controld', addresses: ['76.76.2.3', '76.76.10.3'], addressesV6: ['2606:1a40::3', '2606:1a40:1::3'], dohUrl: 'https://freedns.controld.com/p3', dotHostname: 'p3.freedns.controld.com' },
  { id: 'controld-family', name: 'Control D · family', nameRu: 'Control D · родительский контроль', nameEn: 'Control D · family filter', short: 'CD', icon: 'controld', addresses: ['76.76.2.4', '76.76.10.4'], addressesV6: ['2606:1a40::4', '2606:1a40:1::4'], dohUrl: 'https://freedns.controld.com/family', dotHostname: 'family.freedns.controld.com' },
  { id: 'alternate-dns', name: 'Alternate DNS', nameRu: 'Alternate DNS', nameEn: 'Alternate DNS', short: 'AD', icon: 'alternate-dns', addresses: ['44.222.89.164', '76.223.122.150'], dohUrl: null, dotHostname: null },
  { id: 'neustar', name: 'Neustar UltraDNS · standard (formerly VeriSign)', nameRu: 'Neustar UltraDNS · стандартный (ранее VeriSign)', nameEn: 'Neustar UltraDNS · standard (formerly VeriSign)', short: 'NU', icon: 'neustar', addresses: ['64.6.64.6', '64.6.65.6'], addressesV6: ['2620:74:1b::1:1', '2620:74:1c::2:2'], dohUrl: null, dotHostname: null },
  { id: 'neustar-threat', name: 'Neustar UltraDNS · threat protection', nameRu: 'Neustar UltraDNS · защита от угроз', nameEn: 'Neustar UltraDNS · threat protection', short: 'NU', icon: 'neustar', addresses: ['156.154.70.2', '156.154.71.2'], addressesV6: ['2610:a1:1018::2', '2610:a1:1019::2'], dohUrl: null, dotHostname: null },
  { id: 'neustar-family', name: 'Neustar UltraDNS · family', nameRu: 'Neustar UltraDNS · семейная защита', nameEn: 'Neustar UltraDNS · family protection', short: 'NU', icon: 'neustar', addresses: ['156.154.70.3', '156.154.71.3'], addressesV6: ['2610:a1:1018::3', '2610:a1:1019::3'], dohUrl: null, dotHostname: null },
  { id: 'dnswatch', name: 'DNS.WATCH', nameRu: 'DNS.WATCH', nameEn: 'DNS.WATCH', short: 'DW', icon: 'dnswatch', addresses: ['84.200.69.80', '84.200.70.40'], addressesV6: ['2001:1608:10:25::1c04:b12f', '2001:1608:10:25::9249:d69b'], dohUrl: 'https://resolver2.dns.watch/dns-query', dotHostname: null },
  { id: 'safesurfer', name: 'Safe Surfer DNS', nameRu: 'Safe Surfer DNS', nameEn: 'Safe Surfer DNS', short: 'SS', icon: 'safesurfer', addresses: ['104.197.28.121', '104.155.237.225'], dohUrl: null, dotHostname: null },
  { id: 'freenom', name: 'Freenom World DNS', nameRu: 'Freenom World DNS', nameEn: 'Freenom World DNS', short: 'FW', icon: 'freenom', addresses: ['80.80.80.80', '80.80.81.81'], dohUrl: null, dotHostname: null },
  { id: 'rostelecom', name: 'Rostelecom', nameRu: 'Ростелеком', nameEn: 'Rostelecom', short: 'RT', icon: 'dns', addresses: ['46.61.250.140', '46.61.250.141'], dohUrl: null, dotHostname: null },
];

const TRANSLATIONS = {
  ru: {
    documentTitle: 'DNS Pulse — проверка DNS-серверов',
    metaDescription: 'Проверка ICMP ping и скорости ответа DNS-серверов.',
    brandLabel: 'DNS Pulse — главная',
    versionTitle: 'Версия приложения',
    updateControlsLabel: 'Проверка обновлений',
    updateCheckStarting: 'Проверяем обновления…',
    updateCheckInProgress: 'Проверяем…',
    updateCheckCurrent: 'Установлена последняя версия',
    updateCheckAvailable: 'Доступно обновление: v{version}',
    updateCheckFailed: 'Не удалось проверить обновления',
    updateDesktopOnly: 'Проверка доступна в настольном приложении',
    checkForUpdates: 'Проверить обновления',
    openUpdateRelease: 'Открыть релиз v{version}',
    updateOpenFailed: 'Не удалось открыть страницу релиза.',
    localDiagnostic: 'Локальная диагностика',
    privacyCaption: 'DNS, ICMP и проверка внешнего IP · без аналитики',
    languageLabel: 'Язык интерфейса',
    languageRussian: 'Русский',
    languageEnglish: 'Английский',
    heroEyebrow: 'СЕТЕВАЯ ДИАГНОСТИКА',
    heroTitleFirst: 'Найдите DNS,',
    heroTitleSecond: 'который отвечает быстрее.',
    heroDescription: 'Проверяйте задержку популярных DNS-серверов, добавляйте свои адреса и сравнивайте результаты в одном месте.',
    speedHeroKicker: 'ТЕСТ СКОРОСТИ',
    speedTitle: 'Тест скорости интернета',
    speedHeroSubtitle: 'Автоматически сравниваются быстрые по отклику и ближайший узел; победитель выбирается по краткой проверке скорости и стабильности.',
    speedRun: 'Запустить тест',
    speedPing: 'Пинг · ICMP',
    speedPingInitial: 'Проверяется отдельно',
    speedDownload: 'Загрузка',
    speedUpload: 'Отдача',
    speedMbit: 'Мбит/с',
    speedSelectionHint: 'Автоматический режим кратко проверит до трёх кандидатов и выберет лучший по скорости и стабильности.',
    speedServerSelect: 'Тестовый узел',
    speedServerOptionDistance: '{server} · около {distance} км · HTTP {latency} мс · IQR {jitter} мс',
    speedServerOptionLatency: '{server} · HTTP {latency} мс · IQR {jitter} мс',
    speedManualUnverified: 'Выбранный узел · доступность ещё не подтверждена',
    speedAutoOption: 'Автоматически · лучший баланс скорости и отклика',
    speedLocationPending: 'Определяем приблизительное местоположение по IP…',
    speedLocationLabel: 'Приблизительное местоположение по IP: {location}',
    speedLocationUnavailable: 'Приблизительное местоположение по IP не определено.',
    speedLocationCaveat: 'IP-геолокация приблизительна: VPN/прокси и базы могут указать другой город. Город тестового узла взят из его опубликованного описания; расстояние — оценка по прямой, маршрут может отличаться.',
    speedServersChecking: 'Проверяем доступность тестовых узлов…',
    speedServersError: 'Не удалось проверить список узлов. Попробуйте обновить его.',
    speedServersEmpty: 'Сейчас доступных тестовых узлов нет. Автоматический режим попробует Cloudflare.',
    speedNearestAvailable: 'Ближайший по приблизительной геолокации доступный узел: {server} · около {distance} км по прямой.',
    speedNearestByLatency: 'Доступный узел с наименьшим HTTP-откликом: {server} · {latency} мс (геолокация недоступна).',
    speedSelectionProbeProgress: 'Проверено узлов: {checked}/{total} · отвечают: {available}',
    speedRefreshServers: 'Обновить список',
    speedManualHint: 'В ручном режиме тест запускается на выбранном узле; доступность и калибровка перепроверяются при каждом запуске.',
    speedManualUnavailable: 'Выбранный узел сейчас недоступен. Обновите список, выберите другой узел или переключитесь на автоматический режим.',
    speedDiagnosticAutomatic: 'Автовыбор сравнивает до двух узлов с лучшим HTTP-откликом и ближайший доступный узел (если геолокация определена), проверяет короткие загрузку и отдачу и учитывает разброс задержки. Это оценка только проверенных узлов: маршрут ОС не меняется, а скорость зависит от сервера и фоновой нагрузки.',
    speedSelectionCompared: 'Краткая калибровка кандидатов ({count}):',
    speedSelectionCandidate: '{server}: около {distance} км · HTTP p50 {latency} мс · IQR {jitter} мс · ↓ {download} Мбит/с · ↑ {upload} Мбит/с{selected}',
    speedSelectionChosenSuffix: ' · выбран',
    speedDiagnosticManual: 'Тест выполнен на выбранном узле. Сравните его с автоматическим режимом или другим доступным узлом: маршрут и нагрузка конкретного сервера могут заметно менять результат.',
    speedDiagnosticFallback: 'Публичные узлы не прошли проверку или калибровку, поэтому использован Cloudflare Anycast. Результат зависит от маршрута к его узлу и не является гарантированной максимальной скоростью линии.',
    speedDiagnosticCustom: 'Тест выполнен на указанном пользователем LibreSpeed-совместимом HTTPS-сервере. Его оператор получает калибровочный и измерительный трафик, включая случайные данные отдачи. DNS Pulse не проверяет безопасность или политику этого сервера; результат зависит от его нагрузки и маршрута.',
    speedHeroNote: 'В авто-режиме проверяется до трёх узлов, включая ближайший доступный; калибровка входит в лимит данных. ICMP ping отдельный и может блокироваться. Маршрут выбирает ОС.',
    speedSelectedServer: 'Сервер: {name} · HTTP-отклик {latency} мс',
    networkProfileAria: 'Публичный IP, интернет-провайдер, локальный интерфейс и DNS-серверы',
    networkProfileTitle: 'Сетевой профиль',
    refreshNetworkProfile: 'Обновить сетевой профиль',
    publicIpLabel: 'Публичный IP',
    publicIpLoading: 'Определяем…',
    publicIpUnavailable: 'Не удалось определить',
    internetProviderLabel: 'Интернет-провайдер',
    providerDetecting: 'Определяем…',
    networkProfileUnavailable: 'Не определено',
    networkInterfaceLabel: 'Сетевой интерфейс ПК',
    networkInterfaceUnavailable: 'Не определён',
    networkInterfaceEthernet: 'Ethernet',
    networkInterfaceWifi: 'Wi‑Fi',
    networkInterfaceCellular: 'Сотовый модем',
    networkInterfaceVpn: 'VPN-адаптер',
    networkInterfaceTunnel: 'Туннельный адаптер',
    networkInterfaceVirtual: 'Виртуальный адаптер',
    networkInterfaceVirtualSwitch: 'Виртуальный коммутатор',
    networkInterfaceOther: 'Другой адаптер',
    networkInterfaceNote: 'Показывается активный интерфейс ПК и маршруты, сообщаемые ОС (Windows, Linux, macOS); Wi‑Fi/Ethernet до роутера не раскрывает тип его WAN. Драйвер может сообщать скорость линка, стандарт/сигнал Wi‑Fi или LTE/4G/5G. VPN, виртуальные адаптеры и несколько маршрутов могут влиять на результат.',
    networkRouteIpv4: 'Маршрут IPv4',
    networkRouteIpv6: 'Маршрут IPv6',
    networkRouteVia: 'шлюз {gateway}',
    networkRouteMetric: 'метрика {metric}',
    networkRouteDirect: 'прямой маршрут',
    networkWifiSignal: 'сигнал',
    networkWifiChannel: 'канал',
    networkRouteChanged: 'Обнаружено изменение маршрута. Результаты сети могут отличаться.',
    confirmNetworkRoute: 'Подтвердить и обновить',
    networkRouteConfirmPrompt: 'Маршрут изменился. Обновить сетевой профиль и использовать текущий маршрут для следующих тестов?',
    approximateProviderLabel: '{provider}{asn} · ориентировочно, уверенность: {confidence}',
    providerConfidenceLow: 'низкая',
    providerConfidenceMedium: 'средняя',
    providerConfidenceHigh: 'выше средней',
    routerApiTitle: 'Необязательно: данные WAN роутера',
    routerApiNote: 'Определение по ПК не показывает WAN роутера. Для совместимого TR-064 API укажите локальный адрес и учётные данные роутера. Запрос только читает тип WAN и сообщённые роутером скорости; пароль не сохраняется. По HTTP он передаётся в локальной сети без шифрования — используйте только доверенную сеть.',
    routerHostLabel: 'Адрес',
    routerProtocolLabel: 'Протокол',
    routerPortLabel: 'Порт',
    routerUsernameLabel: 'Имя пользователя',
    routerPasswordLabel: 'Пароль',
    routerQueryButton: 'Получить данные WAN',
    routerApiInitial: 'Поддержка зависит от модели и включённого TR-064 API.',
    routerApiLoading: 'Запрашиваем только сведения WAN у роутера…',
    routerApiSuccess: 'Сведения сообщены устройством; это не определение по интерфейсу ПК.',
    routerWanType: 'Технология WAN',
    routerWanProvider: 'Оператор/тип доступа',
    routerWanMaxRates: 'Максимальная скорость по API',
    routerErrorINVALID_ROUTER_HOST: 'Укажите локальный адрес без схемы и пути.',
    routerErrorROUTER_HOST_MUST_BE_LOCAL: 'Адрес должен разрешаться только в локальный или приватный IP.',
    routerErrorROUTER_HOST_LOOKUP_FAILED: 'Не удалось разрешить локальное имя роутера.',
    routerErrorINVALID_ROUTER_PROTOCOL: 'Допустимы только HTTP и HTTPS.',
    routerErrorINVALID_ROUTER_PORT: 'Для TR-064 разрешены порты 80, 443, 49000 и 49443.',
    routerErrorROUTER_AUTH_REQUIRED: 'Введите имя пользователя и пароль роутера.',
    routerErrorROUTER_API_UNSUPPORTED: 'Совместимый TR-064 API не сообщил параметры WAN.',
    routerErrorROUTER_API_FAULT: 'Роутер отклонил запрос. Проверьте API и учётные данные.',
    routerErrorROUTER_HTTP_ERROR: 'TR-064 API вернул HTTP-ошибку.',
    routerErrorROUTER_REDIRECT_BLOCKED: 'Перенаправление роутера заблокировано.',
    routerErrorROUTER_REQUEST_TIMEOUT: 'Роутер не ответил вовремя.',
    routerErrorROUTER_RESPONSE_TOO_LARGE: 'Ответ роутера слишком большой.',
    routerErrorINVALID_ROUTER_RESPONSE: 'Ответ роутера не распознан.',
    routerErrorROUTER_REQUEST_FAILED: 'Не удалось выполнить локальный TR-064 запрос.',

    externalProfileNoIpNote: 'Публичный IP и провайдер не получены по HTTPS. Нажмите ↻, чтобы повторить.',
    externalProfileTimeoutNote: 'Сервисы определения IP не ответили вовремя; проверьте интернет, DNS и доступ к HTTPS.',
    externalProfileNetworkNote: 'Не удалось подключиться к сервисам определения IP; возможны фильтрация, DNS или временная недоступность.',
    externalProfileInvalidNote: 'Сервисы ответили, но не вернули корректный публичный IP.',
    externalProviderUnavailableNote: 'IP найден, но источники не вернули название провайдера. Это может быть ограничением базы или сетевого пути, а не отсутствием интернета.',
    systemDnsLabel: 'DNS в настройках ОС',
    systemDnsEmpty: 'Не найдены в настройках ОС',
    upstreamDnsLabel: 'Внешний DNS-резолвер',
    upstreamDnsUnavailable: 'Не удалось определить через системный DNS',
    localDnsRelay: 'локальный DNS (возможно, роутер)',
    localResolverLoopback: 'локальный DNS-сервис на этом компьютере',
    localResolverHidden: 'DNS на этом компьютере (адрес скрыт)',
    unknownDnsProvider: 'провайдер не распознан',
    ispExitNote: 'При включённом VPN может отображаться провайдер VPN-сервера.',
    settingsKicker: 'ПАРАМЕТРЫ ИЗМЕРЕНИЯ',
    settingsTitle: 'Настройте тест под свою сеть',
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
    attemptThree: '3 запроса · медиана',
    attemptFive: '5 запросов · медиана',
    attemptsHint: 'Медиана; диапазон min–max',
    fieldTimeout: 'Таймаут ответа',
    timeoutOne: '1 секунда',
    timeoutTwo: '2 секунды',
    timeoutThree: '3 секунды',
    timeoutFive: '5 секунд',
    timeoutHint: 'Базовое ожидание; при задержках адаптивно до 5 секунд',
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
    concurrencyHint: 'Автоматически снижается при таймаутах и повышается при стабильных ответах',
    fieldDnsTransport: 'Проверка DNS-транспорта',
    transportFallback: 'UDP · TCP при сбое',
    transportIndependent: 'UDP и TCP отдельно',
    transportHint: 'TCP не считается доступным только потому, что ответил UDP',
    fieldWarmup: 'Прогрев измерения',
    warmupEnabled: 'Сделать дополнительный прогревочный запрос',
    warmupHint: 'Он не входит в RTT и статистику',
    fieldCacheProbe: 'Кэш и рекурсия',
    cacheProbeEnabled: 'Сравнить обычный запрос с уникальным именем',
    cacheProbeHint: 'Добавит проверку cache miss к каждому серверу',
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
    transportFallbackShort: 'UDP→TCP по сбою',
    transportIndependentShort: 'UDP + TCP',
    warmupShort: 'прогрев',
    cacheProbeShort: 'кэш + рекурсия',
    summarySettings: '{record} · {domain} · {attempts} · {timeout} с · {mode} · {transport} · {concurrency} параллельно{warmup}{cache}{interval}',
    workspaceAria: 'Проверка DNS-серверов',
    serverListKicker: 'ВЫБОР ЦЕЛЕВЫХ DNS-СЕРВЕРОВ',
    serversTitle: 'Серверы для проверки',
    selectAll: 'Выбрать все',
    deselectAll: 'Снять выбор',
    selectedCount: '{count} выбрано',
    selectedDnsCount: 'Выбрано {count}',
    noServersSelected: 'Выберите серверы',
    maxServersLabel: 'Лимит — 96 адресов',
    runTest: 'Проверить серверы',
    popularDns: 'Популярные DNS',
    chooseProviders: 'Выберите провайдеров',
    providerSearchPlaceholder: 'Поиск по названию или IP',
    providerSearchAria: 'Поиск DNS-провайдеров по названию или адресу',
    favoriteFilter: 'Избранное',
    favoriteFilterTitle: 'Показывать избранных провайдеров',
    favoritesFilterAria: 'Показывать только избранные DNS-провайдеры',
    showingProviders: 'Показано {visible} из {total}',
    selectVisible: 'Выбрать видимые',
    deselectVisible: 'Снять видимый выбор',
    providerNoSearchResults: 'Провайдеры не найдены.',
    providerNoFavorites: 'Добавьте провайдеры в избранное кнопкой ★.',
    markFavorite: 'Добавить {name} в избранное',
    unmarkFavorite: 'Убрать {name} из избранного',
    copyDnsAddress: 'Скопировать DNS-адрес {address}',
    copyBestDns: 'Скопировать адрес лучшего DNS',
    dnsAddressCopied: 'DNS-адрес скопирован.',
    dnsAddressCopyFailed: 'Не удалось скопировать DNS-адрес.',
    cancelTest: 'Остановить проверку',
    testCancelled: 'Проверка отменена.',
    resultFilterAria: 'Фильтр результатов DNS',
    filterAll: 'Все',
    filterResponding: 'Успешно',
    filterNoResponse: 'Нет разрешения / DNS-ошибки',
    noFilteredResults: 'Нет DNS-серверов для этого фильтра.',
    retryFailed: 'Повторить сбойные ({count})',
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
    sortMetricAria: 'Сортировать по {metric} {direction}',
    sortAscending: 'по возрастанию',
    sortDescending: 'по убыванию',
    exportTitle: 'Скачать CSV',
    exportAria: 'Скачать результаты в CSV',
    statDnsResponded: 'DNS ответили',
    statUdp: 'UDP/TCP · порт 53',
    statBestDns: 'Лучший успешный DNS RTT',
    statP95Dns: 'DNS RTT p95',
    statP95Foot: '95-й перцентиль успешных ответов',
    statJitter: 'Разброс DNS RTT',
    statJitterFoot: 'Медианный min–max между повторами',
    statPacketLoss: 'Потери ICMP',
    statPacketLossFoot: 'Медиана выбранных серверов',
    tcpFallbackLabel: 'ответ через TCP/53',
    packetLossInline: 'потери {percent}%',
    statBestPing: 'Лучший ICMP ping',
    statAverageDns: 'DNS RTT p50',
    statAverageFoot: '50-й перцентиль успешных DNS-ответов',
    dnsTransportUdp: 'UDP/53',
    dnsTransportTcp: 'TCP/53',
    tcpFallbackDetail: 'UDP/53 не ответил; использован TCP/53. ',
    tcpFallbackTruncatedDetail: 'UDP/53 вернул усечённый ответ; использован TCP/53. ',
    tcpFallbackFailedDetail: 'UDP/53 вернул усечённый ответ, а TCP/53 не завершил запрос. ',
    dnsTruncatedLabel: 'усечённый ответ',
    statusDnsTruncated: 'Усечённый DNS-ответ',
    dnsBothTimedOut: 'UDP/TCP · таймаут',
    dnsBothFailed: 'UDP/TCP · нет ответа',
    dnsBothFailedDetail: 'UDP/53: {udp}. TCP/53: {tcp}.',
    dnsRcodeDetail: 'DNS: {rcode} ({code})',
    dnsIndependentDetail: 'UDP: {udp} · TCP: {tcp}',
    dnsWarmupDetail: 'Прогрев: {result}',
    dnsRetryDetail: 'Повторов после временного сбоя: {count}',
    dnsCacheCompareDetail: 'Кэш: {hit} · новый запрос: {miss}',
    dnsReplyOutcomes: '{transport} итоги измерений: {outcomes}',
    metricP95: 'p95 {time} мс',
    metricJitter: 'разброс {time} мс',
    familyRouteUnavailable: 'IPv{family}: маршрут не найден; проверка пропущена',
    statusDnsNxDomain: 'DNS ответил · домен не найден',
    statusFamilySkipped: 'Семейство IP не доступно в этой сети',
    dnsInterceptionHint: 'Разные адреса DNS сообщили один и тот же внешний рекурсивный узел. Возможны общий upstream или перехват DNS; это эвристика, не доказательство.',
    dnsTruncatedFlag: 'флаг DNS TC=1',
    milliseconds: 'мс',
    chartTitle: 'Самые быстрые успешные разрешения DNS',
    chartSubtitle: 'Меньше — быстрее · только успешные ответы, с указанием транспорта',
    chartEmptyInitial: 'Диаграмма появится после проверки',
    chartNoDns: 'Нет DNS-ответов для диаграммы',
    chartNoDnsDetail: 'Приложение проверяет UDP/53, затем TCP/53. Если оба транспорта не ответили, это не доказывает, что сервер выключен.',
    chartNeedsDns: 'Включите DNS-запросы, чтобы построить диаграмму',
    chartItemTitle: '{name} · {address} — лучший DNS RTT {time} мс ({transport})',
    allResults: 'Все результаты',
    tableDescriptionInitial: 'Проверяются выбранные DNS-адреса',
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
    maxServersError: 'Можно проверять не более 96 адресов за раз',
    reduceServersToast: 'Сократите список до 96 DNS-адресов.',
    domainRequired: 'Введите домен, для которого проверять DNS-запись.',
    buttonChecking: 'Проверяем…',
    modeBothLabel: 'DNS + ICMP',
    modeDnsLabel: 'только DNS',
    modePingLabel: 'только ICMP',
    scanTestingServers: 'Проверяем {count} · {mode}{repeat}',
    scanAutoRunning: 'Автоматическая проверка…',
    scanRunning: 'Проверяем {recordType} · {domain} · {mode}',
    scanSending: 'Отправляем запросы с заданными параметрами…',
    scanProgress: 'Готово {done} из {total}',
    scanProgressElapsed: 'Готово {done} из {total} · прошло {seconds} с',
    scanWaiting: 'Ответы задерживаются — проверка продолжается ({seconds} с)',
    scanPartialResults: 'Получено {done} из {total}; показаны доступные результаты.',
    scanPartialStatus: 'Завершено частично · {done} из {total}',
    scanKeptPreviousResults: 'Проверка прервалась; предыдущие результаты сохранены.',
    apiTestFailed: 'Не удалось выполнить проверку.',
    requestTimedOut: 'Превышено время ожидания ответа.',
    testTimedOut: 'Проверка не ответила вовремя. Попробуйте уменьшить число серверов или увеличить параллельность.',
    testStreamIncomplete: 'Проверка завершилась без полного результата. Запустите её ещё раз.',
    networkFailure: 'Не удалось связаться с локальным сервером приложения.',
    networkNoDnsNoPing: 'Нет ответов на DNS по UDP/53 и TCP/53 и на ICMP ping. Сеть, VPN или брандмауэр могут фильтровать проверки; это не доказывает, что серверы выключены. Сравните результат с системным DNS в диагностике.',
    networkNoDnsNoPingHttps: 'DNS по UDP/53 и TCP/53 и ICMP не ответили, но внешний IP определился через HTTPS. Интернет может быть доступен при фильтрации прямого DNS и ping; сравните результат с системным DNS в диагностике.',
    networkDnsOnlyBlocked: 'DNS не ответил по UDP/53 и TCP/53, хотя ICMP проходит. Ping проверяет только доступность узла, а не DNS. Возможна фильтрация DNS-трафика; откройте диагностику системного DNS.',
    networkTcpFallback: 'Для {count} DNS-серверов UDP/53 не дал полного ответа, поэтому сработал резервный TCP/53. RTT помечен как TCP и не сравнивается напрямую с UDP.',
    networkIndependentTcpFailures: 'Ответ DNS получен, но TCP/53 не прошёл проверку у {count} серверов. Это не отменяет UDP-доступность, но может мешать большим или усечённым ответам.',
    networkIndependentTransportSummary: 'Независимые проверки: UDP не дал полного DNS-результата у {udp} серверов, TCP — у {tcp}. Сбой одного транспорта не отменяет ответ другого.',
    networkDnsNoTransport: 'Не получили полный DNS-ответ ни по UDP/53, ни по TCP/53 от {count} серверов. Сетевой код показывает симптом, но не всегда локализует источник сбоя: возможны устройство/VPN, Wi‑Fi-роутер, сеть или оператор 4G, маршрут либо DNS-сервер. Сравните с системным DNS и откройте диагностику.',
    networkMixedDnsResults: 'Для {fallback} DNS-серверов сработал TCP/53 fallback; ещё у {failed} серверов не получен полный ответ. Возможна фильтрация или проблема маршрута.',
    networkNoDnsReply: 'Нет прямых DNS-ответов по UDP/53 и TCP/53. Это не доказывает, что сервер выключен: сеть, VPN или брандмауэр могут фильтровать запросы. Сравните результат с системным DNS в диагностике.',
    networkNoDnsReplyHttps: 'Внешний IP определился через HTTPS, но DNS по UDP/53 и TCP/53 не ответил. Возможно, сеть, VPN или брандмауэр блокирует прямые DNS-запросы; проверьте системный DNS в диагностике.',
    groupNoResponse: 'Нет ответа · {responded}/{total}',
    groupResponses: 'Ответили {responded}/{total}',
    groupWaiting: 'В очереди · {checked}/{total}',
    groupProgress: 'Проверено {checked}/{total} · ответов {responded}',
    scanError: 'Ошибка проверки',
    dnsRespondedOutcome: 'DNS ответили: {count}',
    icmpModeOutcome: 'режим ICMP',
    scanComplete: 'Проверено {count} · {outcome}',
    lastUpdated: 'Последнее измерение · {time}',
    lastUpdatedPing: 'Последнее обновление ICMP · {time}',
    resultDescription: '{count} · {recordType} {domain}{repeat}',
    resultDescriptionPing: '{count} · обновлён только ICMP ping; DNS-результаты оставлены без изменений.',
    settingsChanged: 'Настройки изменены — нажмите «Проверить серверы»',
    scanLimitError: 'Можно проверять не более 96 адресов за раз',
    statusIpNotFound: 'IP не найден',
    statusDnsAvailable: 'DNS разрешил имя',
    statusError: 'ошибка',
    statusDnsError: 'DNS ответил · {error}',
    statusDnsNoRecord: 'DNS ответил · записей нет',
    statusDnsMixed: 'DNS ответил · измерения расходятся',
    statusDnsTransportMismatch: 'UDP и TCP вернули разные DNS-результаты',
    dnsNoRecordDetail: 'NOERROR, но для запрошенного типа записи данных нет',
    statusPingOnly: 'Только ping',
    statusPingAvailable: 'Ping доступен',
    statusNotChecked: 'Не проверялся',
    statusNoAnswer: 'Нет ответа',
    statusNoDnsReply: 'Нет DNS-ответа',
    statusNoPingReply: 'Нет ICMP-ответа',
    dnsRequestDisabled: 'DNS-запрос отключён',
    noDnsAnswers: 'Нет успешных DNS-разрешений',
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
    unavailable: 'недоступно',
    resolveFailed: 'Не удалось определить IP.',
    enterServerAddress: 'Введите IP-адрес или доменное имя DNS-сервера.',
    serverLimitToast: 'Можно проверять не более 96 адресов за один запуск; остальные пропущены.',
    tooLongAddress: 'Слишком длинный адрес пропущен: {address}',
    duplicateServers: 'Такие адреса уже добавлены или выбраны.',
    customAddedToast: 'Добавлено: {count}. IP определяются автоматически.',
    resetToast: 'Параметры тестирования сброшены.',
    csvServer: 'DNS-сервер',
    csvAddress: 'Адрес',
    csvResolvedIp: 'Определённый IP',
    csvPingMs: 'ICMP ping, мс',
    csvPingReplies: 'ICMP ответы',
    csvPingLoss: 'Потери ICMP, %',
    csvDnsTransport: 'Транспорт DNS',
    csvDnsResolution: 'Разрешение DNS',
    csvDnsUdp: 'Результат UDP/53',
    csvDnsTcp: 'Результат TCP/53',
    csvDnsUdpP50: 'UDP RTT p50, мс',
    csvDnsUdpP95: 'UDP RTT p95, мс',
    csvDnsTcpP50: 'TCP RTT p50, мс',
    csvDnsTcpP95: 'TCP RTT p95, мс',
    csvDnsOutcomes: 'Исходы измерений DNS',
    csvDnsRetries: 'Повторы DNS',
    csvDnsTimeout: 'Адаптивный таймаут DNS, мс',
    csvDnsWarmup: 'Прогрев DNS',
    csvDnsCacheProbe: 'Кэш / уникальное имя',
    csvRouteStatus: 'Маршрут IPv4/IPv6',
    csvRouteAvailable: 'IPv{family}: маршрут обнаружен',
    csvDnsRttMs: 'DNS RTT p50, мс',
    csvDnsP95: 'DNS RTT p95, мс',
    csvDnsReplies: 'DNS ответы',
    csvQueryDomain: 'Домен запроса',
    csvRecordType: 'Тип DNS-записи',
    csvDnsAnswer: 'DNS RCODE / причина',
    csvStatus: 'Статус',
    providerCloudflare: 'Cloudflare',
    providerGoogle: 'Google',
    providerQuad9: 'Quad9',
    providerOpenDns: 'OpenDNS',
    providerAdGuard: 'AdGuard',
    providerYandex: 'Яндекс DNS',
    providerCleanBrowsing: 'CleanBrowsing',
    providerComodo: 'Comodo',
    diagnosticsButton: 'Диагностика',
    diagnosticsButtonAria: 'Запустить диагностику сети',
    diagnosticsTitle: 'Диагностика сетевого пути',
    diagnosticsInitial: 'Сравните системный DNS и прямые запросы по UDP/53 и TCP/53; ICMP проверяется отдельно.',
    diagnosticInitial: 'Запустите диагностику, чтобы сравнить системное разрешение, прямые DNS-запросы и ICMP.',
    diagnosticsLoading: 'Проверяем системное разрешение, UDP/53, TCP/53 и ICMP…',
    diagnosticsUpdated: 'Проверено · {time}',
    diagnosticsError: 'Не удалось выполнить диагностику.',
    closeDiagnostics: 'Скрыть диагностику',
    exportReport: 'Предпросмотр отчёта',
    supportReportTitle: 'Предпросмотр отчёта для поддержки',
    supportReportDescription: 'Проверьте JSON перед отправкой. Чувствительные поля исключены по умолчанию.',
    includeResolverAddresses: 'Включить адреса выбранных DNS-серверов',
    includeSystemDns: 'Включить DNS из настроек ОС и upstream-резолвер',
    includeQueryDomain: 'Включить запрошенный домен',
    reportPreviewLabel: 'Содержимое отчёта',
    copyReport: 'Копировать JSON',
    downloadReport: 'Скачать JSON',
    closeReportPreview: 'Закрыть предпросмотр',
    reportCopied: 'Отчёт скопирован.',
    reportCopyError: 'Не удалось скопировать отчёт.',
    reportNoData: 'Запустите диагностику перед созданием отчёта.',
    systemLookupLabel: 'Системный DNS-запрос',
    configuredDnsLabel: 'DNS в настройках Windows',
    configuredDnsNote: 'Серверы, настроенные в операционной системе',
    upstreamDnsNote: 'Проверка через whoami.akamai.net',
    diagnosticWaiting: 'Ожидание',
    diagnosticReply: 'Ответ',
    diagnosticFailed: 'Не ответил',
    diagnosticNoServers: 'Не настроены',
    diagnosticNoUpstream: 'Не определён',
    diagnosticUdp: 'UDP/53',
    diagnosticTcp: 'TCP/53',
    diagnosticIcmp: 'ICMP ping',
    diagnosticSystemRole: 'DNS из настроек Windows',
    diagnosticReferenceRole: 'Контрольный сервер Cloudflare',
    diagnosticSharedRole: 'Системный DNS и контрольный адрес',
    diagStatusReply: 'Ответ · {time} мс',
    diagStatusReplyNoTime: 'Ответ получен',
    diagStatusRcode: 'Ответ DNS: {rcode}',
    diagStatusNoRecord: 'DNS ответил · записей нет',
    diagStatusTruncated: 'Ответ усечён: {time} мс',
    diagStatusUnavailable: 'Не запускался',
    diagStatusNoReply: 'Ответ не получен',
    diagStatusTimeout: 'Таймаут',
    diagStatusTcpConnectTimeout: 'Таймаут подключения TCP/53',
    diagStatusTcpResponseTimeout: 'TCP подключился, DNS-ответ не пришёл',
    diagStatusRefused: 'Соединение отклонено',
    diagStatusNetwork: 'Сеть недоступна',
    diagStatusHost: 'Узел недоступен',
    diagStatusAccess: 'Доступ запрещён',
    diagStatusNotFound: 'Утилита ping не найдена',
    diagStatusNameNotFound: 'Имя не найдено',
    diagStatusTemporaryDns: 'Временная ошибка системного DNS',
    diagStatusOther: 'Сетевая ошибка · {code}',
    diagSystemSuccess: 'Системный DNS разрешил {domain}: {addresses}.',
    diagSystemFailed: 'Системный DNS не разрешил {domain}: {error}.',
    diagUdpOnly: 'UDP/53 не дал DNS-ответа, но TCP/53 ответил. Возможна фильтрация UDP-трафика.',
    diagUdpTruncatedTcpWorks: 'UDP/53 вернул усечённый ответ, а DNS-ответ получен по TCP/53.',
    diagUdpTruncatedTcpFails: 'UDP/53 вернул усечённый ответ, но полный ответ по TCP/53 получить не удалось.',
    diagTcpOnly: 'TCP/53 не дал DNS-ответа, но UDP/53 ответил.',
    diagAllDnsFailedPing: 'На UDP/53 и TCP/53 DNS-ответов не получено, хотя ICMP проходит. Возможна фильтрация DNS-порта или недоступность резолвера.',
    diagDnsWorks: 'Как минимум один прямой DNS-запрос успешно разрешил имя и вернул запись.',
    diagDnsReplyNoResolution: 'DNS-серверы ответили, но ни один запрос не вернул ожидаемую запись. Смотрите RCODE и тип записи ниже.',
    diagNoDnsPingWorks: 'Прямые DNS-запросы не ответили, но ICMP проходит. Это не доказывает, что сервер выключен.',
    diagNoDnsNoPing: 'Не ответили ни DNS, ни ICMP. Возможны фильтрация или отсутствие маршрута.',
    diagSystemWorksDirectFails: 'Системное разрешение работает, но прямые запросы к выбранным серверам нет.',
    diagnosticHintsTitle: 'Что попробовать дальше',
    diagHintUdpOnly: 'Оставьте TCP/53 доступным или используйте DoH/DoT. Если важен UDP, проверьте правила VPN, роутера и брандмауэра.',
    diagHintTruncated: 'Некоторые DNS-ответы по UDP усечены. Обычный DNS-клиент повторяет такие запросы по TCP; проверьте, что TCP/53 не блокируется.',
    diagHintSystemOnly: 'Сравните список DNS в настройках ОС с выбранными адресами. Политика сети может разрешать только системный резолвер.',
    diagHintPingOnly: 'ICMP отвечает, но это не подтверждает доступность DNS. Отсутствие ответа не локализует сбой: проверьте брандмауэр/VPN устройства, Wi‑Fi-роутер, сеть 4G/оператора, правила порта 53 и системный DNS.',
    diagHintNoDns: 'Если показан таймаут, он не указывает, где потерялся пакет; другие сетевые коды описывают симптом, но не всегда его источник. Возможны брандмауэр/VPN устройства, Wi‑Fi-роутер, сеть 4G/оператора, маршрут или DNS-сервер. Сравните с системным DNS, проверьте шлюз и порт 53, затем повторите тест.',
    diagHintPingBlocked: 'DNS работает, а ICMP нет. Это часто означает, что ping отключён политикой; для выбора резолвера ориентируйтесь на DNS RTT.',
    diagHintNoRecord: 'Резолвер ответил NOERROR, но для выбранного имени или типа записи данных нет. Сверьте домен и тип A/AAAA/MX.',
    diagHintDnsReplyNoResolution: 'Пакет DNS-ответа получен, но RCODE не означает успешное разрешение. NXDOMAIN, REFUSED и SERVFAIL — ответы сервера, а не успешное разрешение имени.',
    diagHintSharedResolver: 'Разные DNS-адреса вернули один внешний адрес рекурсивного узла. Это может быть общий upstream или DNS-перехват; результат является лишь эвристикой.',
    diagnosticErrorGuideTitle: 'Что означают коды и статусы?',
    errorGuideTimeout: 'TIMEOUT / ETIMEDOUT — ответ не пришёл до конца ожидания; таймаут не указывает, где потерялся пакет.',
    errorGuideTcpTimeouts: 'TCP_CONNECT_TIMEOUT — TCP-соединение с портом 53 не установилось; TCP_RESPONSE_TIMEOUT — соединение установлено, но DNS-ответ не пришёл вовремя.',
    errorGuideRefused: 'ECONNREFUSED — соединение отклонено удалённой стороной или сетевым устройством; точный источник не установлен.',
    errorGuideUnreachable: 'ENETUNREACH / EHOSTUNREACH — система сообщает, что сеть или узел недоступны по текущему маршруту.',
    errorGuideAccess: 'EACCES / EPERM — ОС или локальная политика безопасности запретила сетевую операцию.',
    errorGuideName: 'ENOTFOUND / EAI_AGAIN — системный DNS не разрешил имя; EAI_AGAIN обычно временная ошибка.',
    errorGuideRcode: 'RCODE_0 NOERROR — успех; RCODE_1 FORMERR — ошибка формата; RCODE_2 SERVFAIL — сбой сервера; RCODE_3 NXDOMAIN — имя отсутствует; RCODE_4 NOTIMP — операция не поддерживается; RCODE_5 REFUSED — запрос отклонён.',
    errorGuideTruncated: 'TC=1 — ответ DNS усечён; клиент обычно повторяет запрос через TCP/53.',
    errorGuideIpLookup: 'Внешние HTTPS-сервисы IP не ответили или не вернули провайдера; это не доказывает отсутствие интернета.',
    errorGuideIpLookupCodes: 'LOOKUP_TIMEOUT — сервисы не ответили вовремя; LOOKUP_FAILED — ни один источник не вернул корректный IP, причины могут различаться; ISP_UNAVAILABLE — IP найден, название провайдера не получено.',
    errorGuideIpSourceCodes: 'ETIMEDOUT — таймаут сервиса; NETWORK_ERROR — запрос не прошёл (возможны DNS, маршрут, HTTPS или фильтр); HTTP_* — сервис вернул HTTP-статус; INVALID_RESPONSE / INVALID_PUBLIC_IP — неожиданный или непубличный ответ; LOOKUP_REJECTED — сервис сообщил об отказе; PROVIDER_NOT_RETURNED — IP получен без названия оператора.',
    errorGuideResolverCodes: 'INVALID_ADDRESS / INVALID_QUERY — неверный адрес или запрос; RESOLVE_FAILED / NO_ADDRESS — имя не разрешилось в IP; SOCKET_ERROR — ошибка сетевого сокета. Смотрите исходный код и сообщение.',
    errorGuideOtherCode: 'Другой код / ping',
    errorGuideOther: 'Показывается исходный системный код. PING_NOT_FOUND / ENOENT означает, что утилита ping не найдена. ICMP/ping проверяет доступность узла, а не DNS.',
    errorGuideAttribution: 'Таймаут может быть вызван устройством/VPN, Wi‑Fi-роутером, сетью 4G/оператора, маршрутом или DNS-сервером. По одному таймауту нельзя достоверно определить, кто именно отбросил пакет.',
    chartDiagnoseAction: 'Открыть диагностику сети',
    openSecureDnsTest: 'Проверить DoH/DoT',
    providerDetailsKicker: 'СВЕДЕНИЯ О DNS-ПРОВАЙДЕРЕ',
    providerInfoButton: 'Показать DNS и инструкции по шифрованию для {name}',
    providerAddressesLabel: 'Адреса обычного DNS',
    plainDnsLabel: 'Обычный DNS',
    encryptedDnsLabel: 'Шифрование и защищённые адреса',
    dohLabel: 'DNS over HTTPS (DoH)',
    dotLabel: 'DNS over TLS (DoT)',
    endpointNotCatalogued: 'Подтверждённый endpoint не внесён в каталог',
    windowsSetupTitle: 'Как настроить в Windows 11',
    androidSetupTitle: 'Как настроить на Android 9+',
    windowsSetupWithDoh: 'Параметры → Сеть и Интернет → Wi-Fi/Ethernet → Назначение DNS → Изменить → Вручную. Введите IP-адреса выше; включите DNS over HTTPS или режим «Только зашифрованный», если Windows предлагает его для провайдера. Для ручного шаблона используйте указанный DoH URL, если поле доступно.',
    windowsSetupNoDoh: 'В каталоге нет подтверждённого DoH URL для этого провайдера. Ввод IP-адреса в Windows использует обычный незашифрованный DNS.',
    androidSetupWithDot: 'Настройки → Сеть и Интернет → Частный DNS → Имя хоста поставщика. Введите {hostname}. Это включает DoT; системная настройка Android Private DNS не использует DoH.',
    androidSetupNoDot: 'Для Android Private DNS требуется имя DoT-провайдера. Подтверждённое имя не указано; проверьте актуальную документацию поставщика.',
    encryptionNote: 'Защищённые DNS-адреса могут отличаться от IP обычного DNS. Простая замена IP не включает шифрование.',
    controlDUncensoredNote: 'Профиль Control D без фильтрации может помочь при блокировках только на уровне DNS. DoH/DoT шифруют DNS-запрос, но это не VPN и не гарантия обхода DPI, блокировки IP или самого DNS-сервера. DNS Pulse проверяет доступность и не меняет системный DNS.',
    copyDnsEndpoint: 'Скопировать адрес DoH/DoT {endpoint}',
    dnsEndpointCopied: 'Адрес DoH/DoT скопирован.',
    dnsEndpointCopyFailed: 'Не удалось скопировать адрес DoH/DoT.',
    customProviderDetails: 'Для пользовательского IP нельзя надёжно определить поддержку DoH/DoT. Уточните у поставщика точный hostname или URL; не угадывайте его.',
    closeDialog: 'Закрыть',
    groupExpand: 'Показать результаты каждого IP',
    groupCollapse: 'Свернуть результаты IP',
    includePublicIpInReport: 'Включить публичный IP и провайдера в отчёт',
    reportPrivacyNote: 'Публичный IP и провайдер исключены по умолчанию; адреса интерфейсов не показываются и не включаются в отчёт.',
  },
  en: {
    documentTitle: 'DNS Pulse — DNS Server Tester',
    metaDescription: 'Test ICMP ping and DNS server response times.',
    brandLabel: 'DNS Pulse — home',
    versionTitle: 'Application version',
    updateControlsLabel: 'Update checks',
    updateCheckStarting: 'Checking for updates…',
    updateCheckInProgress: 'Checking…',
    updateCheckCurrent: 'You have the latest version',
    updateCheckAvailable: 'Update available: v{version}',
    updateCheckFailed: 'Could not check for updates',
    updateDesktopOnly: 'Update checks are available in the desktop app',
    checkForUpdates: 'Check for updates',
    openUpdateRelease: 'Open v{version} release',
    updateOpenFailed: 'Could not open the release page.',
    localDiagnostic: 'Local diagnostics',
    privacyCaption: 'DNS, ICMP and public IP lookup · no analytics',
    languageLabel: 'Interface language',
    languageRussian: 'Russian',
    languageEnglish: 'English',
    heroEyebrow: 'NETWORK DIAGNOSTICS',
    heroTitleFirst: 'Find the DNS',
    heroTitleSecond: 'server that responds fastest.',
    heroDescription: 'Measure popular DNS servers, add your own addresses, and compare results in one place.',
    speedHeroKicker: 'SPEED TEST',
    speedTitle: 'Internet speed test',
    speedHeroSubtitle: 'Automatic mode compares low-latency and nearby nodes, then chooses using a short speed and stability check.',
    speedRun: 'Start test',
    speedPing: 'Ping · ICMP',
    speedPingInitial: 'Measured separately',
    speedDownload: 'Download',
    speedUpload: 'Upload',
    speedMbit: 'Mbps',
    speedSelectionHint: 'Automatic mode briefly checks up to three candidates and selects the best speed/stability balance.',
    speedServerSelect: 'Test node',
    speedServerOptionDistance: '{server} · about {distance} km · HTTP {latency} ms · IQR {jitter} ms',
    speedServerOptionLatency: '{server} · HTTP {latency} ms · IQR {jitter} ms',
    speedManualUnverified: 'Selected node · availability not confirmed',
    speedAutoOption: 'Automatic · best speed/latency balance',
    speedLocationPending: 'Estimating approximate location from IP…',
    speedLocationLabel: 'Approximate IP location: {location}',
    speedLocationUnavailable: 'Approximate IP location is not available.',
    speedLocationCaveat: 'IP geolocation is approximate: a VPN/proxy or lookup database may show another city. A test node uses its published city label; distance is a straight-line estimate, and network routing can differ.',
    speedServersChecking: 'Checking test-node availability…',
    speedServersError: 'Could not check the test-node list. Try refreshing it.',
    speedServersEmpty: 'No test nodes are currently reachable. Automatic mode will try Cloudflare.',
    speedNearestAvailable: 'Nearest reachable node by approximate geolocation: {server} · about {distance} km straight-line.',
    speedNearestByLatency: 'Reachable node with the lowest HTTP response time: {server} · {latency} ms (geolocation unavailable).',
    speedSelectionProbeProgress: 'Nodes checked: {checked}/{total} · reachable: {available}',
    speedRefreshServers: 'Refresh list',
    speedManualHint: 'Manual mode tests the selected node; availability and calibration are checked again on every run.',
    speedManualUnavailable: 'The selected node is not reachable now. Refresh the list, choose another node, or switch to automatic mode.',
    speedDiagnosticAutomatic: 'Automatic selection compares up to two low-HTTP-latency nodes plus the nearest reachable node (when location is available), briefly calibrates download and upload, and accounts for latency spread. This only compares checked nodes: it cannot change the OS route, and throughput depends on server and background load.',
    speedSelectionCompared: 'Brief candidate calibration ({count}):',
    speedSelectionCandidate: '{server}: about {distance} km · HTTP p50 {latency} ms · IQR {jitter} ms · down {download} Mbps · up {upload} Mbps{selected}',
    speedSelectionChosenSuffix: ' · selected',
    speedDiagnosticManual: 'This test used the manually selected node. Compare it with automatic mode or another reachable node; the route and load of one server can materially change the result.',
    speedDiagnosticFallback: 'The public nodes did not pass availability or calibration, so Cloudflare Anycast was used. Results depend on the route to its edge and are not a guaranteed maximum line speed.',
    speedDiagnosticCustom: 'This test used a user-supplied LibreSpeed-compatible HTTPS server. Its operator receives calibration and measurement traffic, including random upload data. DNS Pulse does not assess the server’s security or privacy policy; results depend on its load and route.',
    speedHeroNote: 'Automatic mode checks up to three nodes, including the nearest reachable one; calibration is included in the data limit. ICMP ping is separate and may be blocked. The OS chooses the network route.',
    speedSelectedServer: 'Server: {name} · HTTP response {latency} ms',
    networkProfileAria: 'Public IP, internet provider, local interface, and DNS resolvers',
    networkProfileTitle: 'Network profile',
    refreshNetworkProfile: 'Refresh network profile',
    publicIpLabel: 'Public IP',
    publicIpLoading: 'Detecting…',
    publicIpUnavailable: 'Could not determine',
    internetProviderLabel: 'Internet provider',
    providerDetecting: 'Detecting…',
    networkProfileUnavailable: 'Not detected',
    networkInterfaceLabel: 'PC network interface',
    networkInterfaceUnavailable: 'Not detected',
    networkInterfaceEthernet: 'Ethernet',
    networkInterfaceWifi: 'Wi‑Fi',
    networkInterfaceCellular: 'Cellular modem',
    networkInterfaceVpn: 'VPN adapter',
    networkInterfaceTunnel: 'Tunnel adapter',
    networkInterfaceVirtual: 'Virtual adapter',
    networkInterfaceVirtualSwitch: 'Virtual switch',
    networkInterfaceOther: 'Other adapter',
    networkInterfaceNote: 'Shows the active PC interface and routes reported by Windows, Linux, or macOS; Wi‑Fi/Ethernet to a router does not reveal its WAN type. Drivers may report link speed, Wi‑Fi standard/signal, or LTE/4G/5G. VPNs, virtual adapters, and competing routes can affect results.',
    networkRouteIpv4: 'IPv4 route',
    networkRouteIpv6: 'IPv6 route',
    networkRouteVia: 'gateway {gateway}',
    networkRouteMetric: 'metric {metric}',
    networkRouteDirect: 'direct route',
    networkWifiSignal: 'signal',
    networkWifiChannel: 'channel',
    networkRouteChanged: 'A route change was detected. Network results may differ.',
    confirmNetworkRoute: 'Confirm and refresh',
    networkRouteConfirmPrompt: 'The network route changed. Refresh the profile and use the current route for future tests?',
    approximateProviderLabel: '{provider}{asn} · estimate, confidence: {confidence}',
    providerConfidenceLow: 'low',
    providerConfidenceMedium: 'medium',
    providerConfidenceHigh: 'medium-high',
    routerApiTitle: 'Optional: router WAN details',
    routerApiNote: 'The PC interface cannot show the router WAN type. For a compatible TR-064 API, enter the local address and router credentials. The request only reads WAN type and router-reported rates; the password is not saved. HTTP sends it unencrypted on the LAN; use a trusted network only.',
    routerHostLabel: 'Address',
    routerProtocolLabel: 'Protocol',
    routerPortLabel: 'Port',
    routerUsernameLabel: 'Username',
    routerPasswordLabel: 'Password',
    routerQueryButton: 'Read WAN details',
    routerApiInitial: 'Support depends on the model and whether TR-064 is enabled.',
    routerApiLoading: 'Reading WAN details from the router…',
    routerApiSuccess: 'Reported by the device; this is not inferred from the PC interface.',
    routerWanType: 'WAN technology',
    routerWanProvider: 'Provider/access type',
    routerWanMaxRates: 'Maximum rates reported by API',
    routerErrorINVALID_ROUTER_HOST: 'Enter a local address without a scheme or path.',
    routerErrorROUTER_HOST_MUST_BE_LOCAL: 'The host must resolve only to a private/local IP address.',
    routerErrorROUTER_HOST_LOOKUP_FAILED: 'Could not resolve the local router name.',
    routerErrorINVALID_ROUTER_PROTOCOL: 'Only HTTP and HTTPS are supported.',
    routerErrorINVALID_ROUTER_PORT: 'Allowed TR-064 ports are 80, 443, 49000, and 49443.',
    routerErrorROUTER_AUTH_REQUIRED: 'Enter the router username and password.',
    routerErrorROUTER_API_UNSUPPORTED: 'The compatible TR-064 API did not report WAN details.',
    routerErrorROUTER_API_FAULT: 'The router rejected the request. Check API access and credentials.',
    routerErrorROUTER_HTTP_ERROR: 'The TR-064 API returned an HTTP error.',
    routerErrorROUTER_REDIRECT_BLOCKED: 'Router redirects are blocked for security.',
    routerErrorROUTER_REQUEST_TIMEOUT: 'The router did not respond in time.',
    routerErrorROUTER_RESPONSE_TOO_LARGE: 'The router response is too large.',
    routerErrorINVALID_ROUTER_RESPONSE: 'The router response could not be parsed.',
    routerErrorROUTER_REQUEST_FAILED: 'The local TR-064 request failed.',

    externalProfileNoIpNote: 'Public IP and provider were not returned over HTTPS. Press ↻ to retry.',
    externalProfileTimeoutNote: 'IP lookup services did not respond in time; check connectivity, DNS, and HTTPS access.',
    externalProfileNetworkNote: 'Could not connect to IP lookup services; filtering, DNS, or a temporary outage may be involved.',
    externalProfileInvalidNote: 'The services responded but did not return a valid public IP.',
    externalProviderUnavailableNote: 'IP was found, but the lookup sources did not identify the provider. This may reflect a database or network-path limitation, not a lack of internet access.',
    systemDnsLabel: 'DNS configured in the OS',
    systemDnsEmpty: 'No DNS servers found in OS settings',
    upstreamDnsLabel: 'External recursive resolver',
    upstreamDnsUnavailable: 'Could not detect through system DNS',
    localDnsRelay: 'local DNS (possibly router)',
    localResolverLoopback: 'local DNS service on this computer',
    localResolverHidden: 'DNS resolver on this computer (address hidden)',
    unknownDnsProvider: 'provider not recognized',
    ispExitNote: 'With a VPN enabled, this may show the VPN exit provider.',
    settingsKicker: 'TEST SETTINGS',
    settingsTitle: 'Tune the test for your network',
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
    attemptThree: '3 requests · median',
    attemptFive: '5 requests · median',
    attemptsHint: 'Median; min–max range',
    fieldTimeout: 'Response timeout',
    timeoutOne: '1 second',
    timeoutTwo: '2 seconds',
    timeoutThree: '3 seconds',
    timeoutFive: '5 seconds',
    timeoutHint: 'Base wait; adaptively increases up to 5 seconds on slow links',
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
    concurrencyHint: 'Automatically decreases on timeouts and grows when replies are stable',
    fieldDnsTransport: 'DNS transport check',
    transportFallback: 'UDP · TCP on failure',
    transportIndependent: 'UDP and TCP separately',
    transportHint: 'UDP success does not imply TCP availability',
    fieldWarmup: 'Measurement warm-up',
    warmupEnabled: 'Send one additional warm-up query',
    warmupHint: 'Excluded from RTT statistics',
    fieldCacheProbe: 'Cache and recursion',
    cacheProbeEnabled: 'Compare a normal query with a unique name',
    cacheProbeHint: 'Adds a cache-miss probe for each server',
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
    transportFallbackShort: 'UDP→TCP on failure',
    transportIndependentShort: 'UDP + TCP',
    warmupShort: 'warm-up',
    cacheProbeShort: 'cache + recursion',
    summarySettings: '{record} · {domain} · {attempts} · {timeout}s · {mode} · {transport} · {concurrency} at once{warmup}{cache}{interval}',
    workspaceAria: 'DNS server testing',
    serverListKicker: 'DNS SERVER SELECTION',
    serversTitle: 'Servers to test',
    selectAll: 'Select all',
    deselectAll: 'Clear selection',
    selectedCount: '{count} selected',
    selectedDnsCount: '{count} selected',
    noServersSelected: 'Select servers',
    maxServersLabel: 'Limit: 96 addresses',
    runTest: 'Test servers',
    popularDns: 'Popular DNS',
    chooseProviders: 'Choose providers',
    providerSearchPlaceholder: 'Search by name or IP',
    providerSearchAria: 'Search DNS providers by name or address',
    favoriteFilter: 'Favorites',
    favoriteFilterTitle: 'Show favorite providers',
    favoritesFilterAria: 'Show favorite DNS providers only',
    showingProviders: 'Showing {visible} of {total}',
    selectVisible: 'Select visible',
    deselectVisible: 'Clear visible selection',
    providerNoSearchResults: 'No providers found.',
    providerNoFavorites: 'Mark providers as favorites with the ★ button.',
    markFavorite: 'Add {name} to favorites',
    unmarkFavorite: 'Remove {name} from favorites',
    copyDnsAddress: 'Copy DNS address {address}',
    copyBestDns: 'Copy the fastest DNS address',
    dnsAddressCopied: 'DNS address copied.',
    dnsAddressCopyFailed: 'Could not copy the DNS address.',
    cancelTest: 'Stop test',
    testCancelled: 'Test cancelled.',
    resultFilterAria: 'DNS result filter',
    filterAll: 'All',
    filterResponding: 'Resolved',
    filterNoResponse: 'No resolution / DNS errors',
    noFilteredResults: 'No DNS servers match this filter.',
    retryFailed: 'Retry failed ({count})',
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
    sortMetricAria: 'Sort by {metric} {direction}',
    sortAscending: 'ascending',
    sortDescending: 'descending',
    exportTitle: 'Download CSV',
    exportAria: 'Download results as CSV',
    statDnsResponded: 'DNS responses',
    statUdp: 'UDP/TCP · port 53',
    statBestDns: 'Best successful DNS RTT',
    statP95Dns: 'DNS RTT p95',
    statP95Foot: '95th percentile of successful replies',
    statJitter: 'DNS RTT spread',
    statJitterFoot: 'Median min–max across repeats',
    statPacketLoss: 'ICMP packet loss',
    statPacketLossFoot: 'Median across selected servers',
    tcpFallbackLabel: 'TCP/53 fallback',
    packetLossInline: '{percent}% packet loss',
    statBestPing: 'Best ICMP ping',
    statAverageDns: 'DNS RTT p50',
    statAverageFoot: '50th percentile of successful DNS replies',
    dnsTransportUdp: 'UDP/53',
    dnsTransportTcp: 'TCP/53',
    tcpFallbackDetail: 'UDP/53 did not respond; TCP/53 fallback was used. ',
    tcpFallbackTruncatedDetail: 'UDP/53 returned a truncated response; TCP/53 fallback was used. ',
    tcpFallbackFailedDetail: 'UDP/53 returned a truncated response and TCP/53 did not complete the query. ',
    dnsTruncatedLabel: 'truncated response',
    statusDnsTruncated: 'Truncated DNS response',
    dnsBothTimedOut: 'UDP/TCP · timed out',
    dnsBothFailed: 'UDP/TCP · no reply',
    dnsBothFailedDetail: 'UDP/53: {udp}. TCP/53: {tcp}.',
    dnsRcodeDetail: 'DNS: {rcode} ({code})',
    dnsIndependentDetail: 'UDP: {udp} · TCP: {tcp}',
    dnsWarmupDetail: 'Warm-up: {result}',
    dnsRetryDetail: 'Retries after transient failures: {count}',
    dnsCacheCompareDetail: 'Cached: {hit} · unique query: {miss}',
    dnsReplyOutcomes: '{transport} sample outcomes: {outcomes}',
    metricP95: 'p95 {time} ms',
    metricJitter: 'spread {time} ms',
    familyRouteUnavailable: 'IPv{family}: no route found; probe skipped',
    statusDnsNxDomain: 'DNS replied · name not found',
    statusFamilySkipped: 'IP family is unavailable on this network',
    dnsInterceptionHint: 'Different DNS destinations reported the same external recursive endpoint. This may indicate a shared upstream or DNS interception; it is a heuristic, not proof.',
    dnsTruncatedFlag: 'DNS TC=1 flag',
    milliseconds: 'ms',
    chartTitle: 'Fastest successful DNS resolutions',
    chartSubtitle: 'Lower is faster · successful replies only, with transport shown',
    chartEmptyInitial: 'The chart will appear after a test',
    chartNoDns: 'No DNS responses to chart',
    chartNoDnsDetail: 'The app tries UDP/53, then TCP/53. No reply on either transport does not prove the resolver is down.',
    chartNeedsDns: 'Enable DNS queries to build this chart',
    chartItemTitle: '{name} · {address} — best DNS RTT {time} ms ({transport})',
    allResults: 'All results',
    tableDescriptionInitial: 'Testing selected DNS addresses',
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
    maxServersError: 'You can test no more than 96 addresses at once',
    reduceServersToast: 'Reduce the selection to 96 DNS addresses or fewer.',
    domainRequired: 'Enter a domain to query for DNS records.',
    buttonChecking: 'Testing…',
    modeBothLabel: 'DNS + ICMP',
    modeDnsLabel: 'DNS only',
    modePingLabel: 'ICMP only',
    scanTestingServers: 'Testing {count} · {mode}{repeat}',
    scanAutoRunning: 'Automatic test running…',
    scanRunning: 'Testing {recordType} · {domain} · {mode}',
    scanSending: 'Sending requests with the selected settings…',
    scanProgress: '{done} of {total} complete',
    scanProgressElapsed: '{done} of {total} complete · {seconds}s elapsed',
    scanWaiting: 'Responses are taking a while; the test is still running ({seconds}s)',
    scanPartialResults: 'Received {done} of {total}; showing available results.',
    scanPartialStatus: 'Partially complete · {done} of {total}',
    scanKeptPreviousResults: 'The refresh failed; previous results are still shown.',
    apiTestFailed: 'The test could not be completed.',
    requestTimedOut: 'The request timed out.',
    testTimedOut: 'The test did not return in time. Try fewer servers or more parallel checks.',
    testStreamIncomplete: 'The test ended without all results. Run it again.',
    networkFailure: 'Could not connect to the local application server.',
    networkNoDnsNoPing: 'DNS over UDP/53 and TCP/53 and ICMP ping did not respond. The network, VPN, or firewall may be filtering the checks; this does not prove the servers are down. Compare with system DNS in diagnostics.',
    networkNoDnsNoPingHttps: 'DNS over UDP/53 and TCP/53 and ICMP did not respond, but the public IP lookup succeeded over HTTPS. Internet may be available while direct DNS and ping are filtered; compare with system DNS in diagnostics.',
    networkDnsOnlyBlocked: 'DNS did not respond over UDP/53 or TCP/53, although ICMP works. Ping only tests host reachability, not DNS. DNS traffic may be filtered; open system DNS diagnostics.',
    networkTcpFallback: 'UDP/53 did not provide a complete response for {count} DNS servers, so the TCP/53 fallback worked. RTT is marked TCP and should not be compared directly with UDP.',
    networkIndependentTcpFailures: 'DNS replied, but TCP/53 failed for {count} servers. UDP remains reachable, but large or truncated responses may be affected.',
    networkIndependentTransportSummary: 'Independent checks: UDP did not provide a complete DNS result for {udp} servers; TCP did not for {tcp}. A failure on one transport does not cancel a reply on the other.',
    networkDnsNoTransport: 'No complete DNS response arrived over UDP/53 or TCP/53 from {count} servers. A network code describes the symptom but does not always identify its source: possibilities include the device/VPN, Wi‑Fi router, 4G network/operator, route, or DNS server. Compare with system DNS and open diagnostics.',
    networkMixedDnsResults: 'The TCP/53 fallback worked for {fallback} DNS servers; no complete response arrived for {failed} others. Filtering or a route issue may be involved.',
    networkNoDnsReply: 'No direct DNS replies arrived over UDP/53 or TCP/53. This does not prove a server is down: the network, VPN, or firewall may filter the requests. Compare with system DNS in diagnostics.',
    networkNoDnsReplyHttps: 'The public IP lookup succeeded over HTTPS, but DNS over UDP/53 and TCP/53 did not respond. The network, VPN, or firewall may be blocking direct DNS; check system DNS in diagnostics.',
    groupNoResponse: 'No response · {responded}/{total}',
    groupResponses: 'Responded {responded}/{total}',
    groupWaiting: 'Queued · {checked}/{total}',
    groupProgress: 'Checked {checked}/{total} · replies {responded}',
    scanError: 'Test error',
    dnsRespondedOutcome: 'DNS responses: {count}',
    icmpModeOutcome: 'ICMP mode',
    scanComplete: 'Checked {count} · {outcome}',
    lastUpdated: 'Last measurement · {time}',
    lastUpdatedPing: 'Last ICMP refresh · {time}',
    resultDescription: '{count} · {recordType} {domain}{repeat}',
    resultDescriptionPing: '{count} · only ICMP ping was refreshed; DNS results were left unchanged.',
    settingsChanged: 'Settings changed — click “Test servers” to run again',
    scanLimitError: 'You can test no more than 96 addresses at once',
    statusIpNotFound: 'IP not found',
    statusDnsAvailable: 'DNS resolved the name',
    statusError: 'error',
    statusDnsError: 'DNS replied · {error}',
    statusDnsNoRecord: 'DNS replied · no records',
    statusDnsMixed: 'DNS replied · measurements differ',
    statusDnsTransportMismatch: 'UDP and TCP DNS results differ',
    dnsNoRecordDetail: 'NOERROR, but no data exists for the requested record type',
    statusPingOnly: 'Ping only',
    statusPingAvailable: 'Ping available',
    statusNotChecked: 'Not tested',
    statusNoAnswer: 'No response',
    statusNoDnsReply: 'No DNS response',
    statusNoPingReply: 'No ICMP response',
    dnsRequestDisabled: 'DNS query disabled',
    noDnsAnswers: 'No successful DNS resolutions',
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
    unavailable: 'unavailable',
    resolveFailed: 'Could not resolve the IP address.',
    enterServerAddress: 'Enter a DNS server IP address or domain name.',
    serverLimitToast: 'Only 96 addresses can be tested at once; the remaining entries were skipped.',
    tooLongAddress: 'Address is too long and was skipped: {address}',
    duplicateServers: 'These addresses are already selected or added.',
    customAddedToast: 'Added: {count}. Resolving IP addresses automatically.',
    resetToast: 'Test settings have been reset.',
    csvServer: 'DNS server',
    csvAddress: 'Address',
    csvResolvedIp: 'Resolved IP',
    csvPingMs: 'ICMP ping, ms',
    csvPingReplies: 'ICMP replies',
    csvPingLoss: 'ICMP loss, %',
    csvDnsTransport: 'DNS transport',
    csvDnsResolution: 'DNS resolution',
    csvDnsUdp: 'UDP/53 result',
    csvDnsTcp: 'TCP/53 result',
    csvDnsUdpP50: 'UDP RTT p50, ms',
    csvDnsUdpP95: 'UDP RTT p95, ms',
    csvDnsTcpP50: 'TCP RTT p50, ms',
    csvDnsTcpP95: 'TCP RTT p95, ms',
    csvDnsOutcomes: 'DNS sample outcomes',
    csvDnsRetries: 'DNS retries',
    csvDnsTimeout: 'DNS adaptive timeout, ms',
    csvDnsWarmup: 'DNS warm-up',
    csvDnsCacheProbe: 'Cache / unique name',
    csvRouteStatus: 'IPv4/IPv6 route',
    csvRouteAvailable: 'IPv{family}: route detected',
    csvDnsRttMs: 'DNS RTT p50, ms',
    csvDnsP95: 'DNS RTT p95, ms',
    csvDnsReplies: 'DNS replies',
    csvQueryDomain: 'Query domain',
    csvRecordType: 'DNS record type',
    csvDnsAnswer: 'DNS RCODE / status',
    csvStatus: 'Status',
    providerCloudflare: 'Cloudflare',
    providerGoogle: 'Google',
    providerQuad9: 'Quad9',
    providerOpenDns: 'OpenDNS',
    providerAdGuard: 'AdGuard',
    providerYandex: 'Yandex DNS',
    providerCleanBrowsing: 'CleanBrowsing',
    providerComodo: 'Comodo',
    diagnosticsButton: 'Diagnostics',
    diagnosticsButtonAria: 'Run network diagnostics',
    diagnosticsTitle: 'Network path diagnostics',
    diagnosticsInitial: 'Compare system DNS with direct UDP/53 and TCP/53 requests; ICMP is tested separately.',
    diagnosticInitial: 'Run diagnostics to compare system name resolution, direct DNS requests, and ICMP.',
    diagnosticsLoading: 'Testing system resolution, UDP/53, TCP/53, and ICMP…',
    diagnosticsUpdated: 'Checked · {time}',
    diagnosticsError: 'Could not run diagnostics.',
    closeDiagnostics: 'Hide diagnostics',
    exportReport: 'Preview support report',
    supportReportTitle: 'Support report preview',
    supportReportDescription: 'Review the JSON before sharing. Sensitive fields are excluded by default.',
    includeResolverAddresses: 'Include selected DNS server addresses',
    includeSystemDns: 'Include OS-configured DNS and upstream resolver',
    includeQueryDomain: 'Include the queried domain',
    reportPreviewLabel: 'Report contents',
    copyReport: 'Copy JSON',
    downloadReport: 'Download JSON',
    closeReportPreview: 'Close preview',
    reportCopied: 'Report copied.',
    reportCopyError: 'Could not copy the report.',
    reportNoData: 'Run diagnostics before creating a report.',
    systemLookupLabel: 'System DNS lookup',
    configuredDnsLabel: 'DNS configured in Windows',
    configuredDnsNote: 'Resolvers configured in the operating system',
    upstreamDnsNote: 'Checked via whoami.akamai.net',
    diagnosticWaiting: 'Waiting',
    diagnosticReply: 'Response',
    diagnosticFailed: 'No response',
    diagnosticNoServers: 'Not configured',
    diagnosticNoUpstream: 'Not detected',
    diagnosticUdp: 'UDP/53',
    diagnosticTcp: 'TCP/53',
    diagnosticIcmp: 'ICMP ping',
    diagnosticSystemRole: 'DNS configured in Windows',
    diagnosticReferenceRole: 'Cloudflare reference server',
    diagnosticSharedRole: 'System DNS and reference address',
    diagStatusReply: 'Reply · {time} ms',
    diagStatusReplyNoTime: 'Response received',
    diagStatusRcode: 'DNS response: {rcode}',
    diagStatusNoRecord: 'DNS replied · no records',
    diagStatusTruncated: 'Truncated reply: {time} ms',
    diagStatusUnavailable: 'Not tested',
    diagStatusNoReply: 'No response received',
    diagStatusTimeout: 'Timed out',
    diagStatusTcpConnectTimeout: 'TCP/53 connection timed out',
    diagStatusTcpResponseTimeout: 'TCP connected, no DNS reply',
    diagStatusRefused: 'Connection refused',
    diagStatusNetwork: 'Network unreachable',
    diagStatusHost: 'Host unreachable',
    diagStatusAccess: 'Access denied',
    diagStatusNotFound: 'ping utility not found',
    diagStatusNameNotFound: 'Name not found',
    diagStatusTemporaryDns: 'Temporary system DNS error',
    diagStatusOther: 'Network error · {code}',
    diagSystemSuccess: 'System DNS resolved {domain}: {addresses}.',
    diagSystemFailed: 'System DNS could not resolve {domain}: {error}.',
    diagUdpOnly: 'UDP/53 returned no DNS reply, but TCP/53 did. UDP traffic may be filtered.',
    diagUdpTruncatedTcpWorks: 'UDP/53 returned a truncated response, and a DNS reply arrived over TCP/53.',
    diagUdpTruncatedTcpFails: 'UDP/53 returned a truncated response, but TCP/53 did not return a complete DNS reply.',
    diagTcpOnly: 'TCP/53 returned no DNS reply, but UDP/53 did.',
    diagAllDnsFailedPing: 'No DNS reply arrived over UDP/53 or TCP/53, although ICMP works. DNS traffic may be filtered or the resolver may be unreachable.',
    diagDnsWorks: 'At least one direct DNS request successfully resolved the name and returned a record.',
    diagDnsReplyNoResolution: 'DNS servers replied, but none returned the expected record. Check the RCODE and record type below.',
    diagNoDnsPingWorks: 'Direct DNS requests did not respond, but ICMP works. This does not prove the server is down.',
    diagNoDnsNoPing: 'Neither DNS nor ICMP responded. Traffic may be filtered or there may be no route.',
    diagSystemWorksDirectFails: 'System name resolution works, but direct requests to the selected servers do not.',
    diagnosticHintsTitle: 'What to try next',
    diagHintUdpOnly: 'Keep TCP/53 available or use DoH/DoT. If UDP is required, review VPN, router, and firewall rules.',
    diagHintTruncated: 'Some UDP DNS replies are truncated. DNS clients retry these queries over TCP; check that TCP/53 is not blocked.',
    diagHintSystemOnly: 'Compare the OS DNS list with the selected addresses. Network policy may permit only the system resolver.',
    diagHintPingOnly: 'ICMP replies do not confirm DNS availability. No reply does not locate the failure; check the device firewall/VPN, Wi‑Fi router, 4G network/operator, port 53 rules, and system DNS.',
    diagHintNoDns: 'A timeout does not show where a packet was lost; other network codes describe the symptom but may not identify its source. Possibilities include the device firewall/VPN, Wi‑Fi router, 4G network/operator, route, or DNS server. Compare with system DNS, check the gateway and port 53, then retry.',
    diagHintPingBlocked: 'DNS works but ICMP does not. Ping may be disabled by policy; compare resolvers using DNS RTT.',
    diagHintNoRecord: 'The resolver replied with NOERROR, but returned no data for this name or record type. Check the domain and A/AAAA/MX type.',
    diagHintDnsReplyNoResolution: 'A DNS reply arrived, but its RCODE does not mean successful resolution. NXDOMAIN, REFUSED, and SERVFAIL are server replies, not successful name resolution.',
    diagHintSharedResolver: 'Different DNS addresses returned the same external recursive endpoint. This may be a shared upstream or DNS interception; it is only a heuristic.',
    diagnosticErrorGuideTitle: 'What do the codes and statuses mean?',
    errorGuideTimeout: 'TIMEOUT / ETIMEDOUT — no reply arrived before the wait expired; a timeout does not identify where the packet was lost.',
    errorGuideTcpTimeouts: 'TCP_CONNECT_TIMEOUT — TCP to port 53 was not established; TCP_RESPONSE_TIMEOUT — the connection opened, but no DNS reply arrived in time.',
    errorGuideRefused: 'ECONNREFUSED — the remote side or a network device actively refused the connection; this does not identify which device.',
    errorGuideUnreachable: 'ENETUNREACH / EHOSTUNREACH — the operating system reports that the network or host is unreachable on the current route.',
    errorGuideAccess: 'EACCES / EPERM — the OS or local security policy denied the socket operation.',
    errorGuideName: 'ENOTFOUND / EAI_AGAIN — system DNS could not resolve a name; EAI_AGAIN is usually temporary.',
    errorGuideRcode: 'RCODE_0 NOERROR — success; RCODE_1 FORMERR — format error; RCODE_2 SERVFAIL — server failure; RCODE_3 NXDOMAIN — name does not exist; RCODE_4 NOTIMP — operation unsupported; RCODE_5 REFUSED — request refused.',
    errorGuideTruncated: 'TC=1 — the DNS reply is truncated; clients usually retry over TCP/53.',
    errorGuideIpLookup: 'External HTTPS IP services did not respond or did not return a provider; this does not prove that internet access is down.',
    errorGuideIpLookupCodes: 'LOOKUP_TIMEOUT — lookup services did not respond in time; LOOKUP_FAILED — no source returned a valid IP, and the causes may differ; ISP_UNAVAILABLE — an IP was found but the provider name was not returned.',
    errorGuideIpSourceCodes: 'ETIMEDOUT — service timeout; NETWORK_ERROR — request failed (DNS, route, HTTPS, or filtering may be involved); HTTP_* — the service returned an HTTP status; INVALID_RESPONSE / INVALID_PUBLIC_IP — unexpected or non-public response; LOOKUP_REJECTED — the service reported a failure; PROVIDER_NOT_RETURNED — IP was found without a provider name.',
    errorGuideResolverCodes: 'INVALID_ADDRESS / INVALID_QUERY — invalid address or query; RESOLVE_FAILED / NO_ADDRESS — the name did not resolve to an IP; SOCKET_ERROR — a network socket error. Check the original code and message.',
    errorGuideOtherCode: 'Other code / ping',
    errorGuideOther: 'The original system code is shown. PING_NOT_FOUND / ENOENT means the ping utility is missing. ICMP/ping checks host reachability, not DNS.',
    errorGuideAttribution: 'A timeout may involve the device/VPN, Wi‑Fi router, 4G network/operator, route, or DNS server. A timeout alone cannot reliably identify which one dropped the packet.',
    chartDiagnoseAction: 'Open network diagnostics',
    openSecureDnsTest: 'Check DoH / DoT',
    providerDetailsKicker: 'DNS PROVIDER DETAILS',
    providerInfoButton: 'Show DNS and encryption setup for {name}',
    providerAddressesLabel: 'Standard DNS addresses',
    plainDnsLabel: 'Standard DNS',
    encryptedDnsLabel: 'Encryption and secure endpoints',
    dohLabel: 'DNS over HTTPS (DoH)',
    dotLabel: 'DNS over TLS (DoT)',
    endpointNotCatalogued: 'No verified endpoint is listed in the catalog',
    windowsSetupTitle: 'Windows 11 setup',
    androidSetupTitle: 'Android 9+ setup',
    windowsSetupWithDoh: 'Settings → Network & Internet → Wi-Fi/Ethernet → DNS server assignment → Edit → Manual. Enter the IP addresses above; enable DNS over HTTPS or “Encrypted only” if Windows offers it for this provider. Use the DoH URL as a manual template if that field is available.',
    windowsSetupNoDoh: 'The catalog has no verified DoH URL for this provider. Entering an IP address in Windows uses standard, unencrypted DNS.',
    androidSetupWithDot: 'Settings → Network & Internet → Private DNS → Private DNS provider hostname. Enter {hostname}. This enables DoT; Android Private DNS does not use DoH.',
    androidSetupNoDot: 'Android Private DNS requires a DoT provider hostname. No verified hostname is listed; check the provider’s current documentation.',
    encryptionNote: 'Secure DNS endpoints may differ from the IPs used for standard DNS. Replacing an IP alone does not enable encryption.',
    controlDUncensoredNote: 'Control D’s uncensored profile may help with DNS-only filtering. DoH/DoT encrypt DNS queries, but they are not a VPN and cannot guarantee bypassing DPI, IP blocks, or blocks on the resolver endpoint. DNS Pulse checks reachability; it does not change system DNS.',
    copyDnsEndpoint: 'Copy DoH/DoT endpoint {endpoint}',
    dnsEndpointCopied: 'DoH/DoT endpoint copied.',
    dnsEndpointCopyFailed: 'Could not copy the DoH/DoT endpoint.',
    customProviderDetails: 'DoH/DoT support cannot be reliably determined from a custom IP. Ask the provider for its exact hostname or URL; do not guess.',
    closeDialog: 'Close',
    groupExpand: 'Show per-IP results',
    groupCollapse: 'Collapse per-IP results',
    includePublicIpInReport: 'Include public IP and provider in the report',
    reportPrivacyNote: 'The public IP and ISP are excluded by default; interface IPs are never shown or included in the report.',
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
  transportMode: 'fallback',
  warmup: true,
  cacheProbe: false,
  intervalSeconds: 60,
  autoRun: true,
};
const SETTINGS_STORAGE_KEY = 'dns-pulse-settings-v1';
const SERVER_SELECTION_STORAGE_KEY = 'dns-pulse-selection-v1';

const state = {
  selectedProviders: new Set(PROVIDERS.map((provider) => provider.id)),
  favoriteProviders: new Set(),
  showFavoritesOnly: false,
  resultFilter: 'all',
  customServers: [],
  results: [],
  lastSettings: { ...DEFAULT_SETTINGS },
  sorting: 'dns',
  sortDirection: 'asc',
  isTesting: false,
  autoTimer: null,
  toastTimer: null,
  lastTestSignature: null,
  lastTestStatus: '',
  lastTestDuration: '',
  lastCheckedAt: null,
  appInfo: null,
  updateCheckStatus: 'starting',
  updateCheckPromise: null,
  latestReleaseVersion: '',
  updateAnnouncedVersion: '',
  networkProfile: null,
  diagnostics: null,
  diagnosticsError: null,
  diagnosticsRunning: false,
  expandedProviders: new Set(),
  providerDialogProviderId: null,
  providerDialogCustomAddress: '',
  appVersion: typeof window.DNS_PULSE_VERSION === 'string' ? window.DNS_PULSE_VERSION : '',
  externalIp: null,
  approximateLocation: null,
  externalIpChecked: false,
  externalProfileError: null,
  internetProvider: null,
  internetProviderAsn: null,
  internetProviderConfidence: null,
  routerProfile: null,
  routerApiLoading: false,
  routerApiErrorCode: null,
  networkRouteSignature: null,
  networkRouteChangePending: false,
  routePollTimer: null,
  profileLoading: false,
  profileRequestId: 0,
  profileDeadlineTimer: null,
  currentTestProgress: null,
  currentTestMode: null,
  currentTestController: null,
  testCancelRequested: false,
  language: 'ru',
  currentTestAutomatic: false,
};

const elements = {
  providerList: document.getElementById('providerList'),
  providerSearch: document.getElementById('providerSearch'),
  providerFilterCount: document.getElementById('providerFilterCount'),
  favoritesFilterButton: document.getElementById('favoritesFilterButton'),
  selectedCount: document.getElementById('selectedCount'),
  selectAllButton: document.getElementById('selectAllButton'),
  customInput: document.getElementById('customInput'),
  addCustomButton: document.getElementById('addCustomButton'),
  customTags: document.getElementById('customTags'),
  runTestButton: document.getElementById('runTestButton'),
  runTestLabel: document.querySelector('.run-button-label'),
  cancelTestButton: document.getElementById('cancelTestButton'),
  autoRunToggle: document.getElementById('autoRunToggle'),
  scanIndicator: document.getElementById('scanIndicator'),
  scanStatus: document.getElementById('scanStatus'),
  scanDuration: document.getElementById('scanDuration'),
  appVersion: document.getElementById('appVersion'),
  updateStatus: document.getElementById('updateStatus'),
  checkUpdatesButton: document.getElementById('checkUpdatesButton'),
  openReleasesButton: document.getElementById('openReleasesButton'),
  externalIpValue: document.getElementById('externalIpValue'),
  ispValue: document.getElementById('ispValue'),
  externalProfileNote: document.getElementById('externalProfileNote'),
  networkInterfaceValue: document.getElementById('networkInterfaceValue'),
  networkInterfaceDetails: document.getElementById('networkInterfaceDetails'),
  networkRouteValue: document.getElementById('networkRouteValue'),
  networkRouteChangeNote: document.getElementById('networkRouteChangeNote'),
  confirmNetworkRouteButton: document.getElementById('confirmNetworkRouteButton'),
  routerApiHost: document.getElementById('routerApiHost'),
  routerApiProtocol: document.getElementById('routerApiProtocol'),
  routerApiPort: document.getElementById('routerApiPort'),
  routerApiUsername: document.getElementById('routerApiUsername'),
  routerApiPassword: document.getElementById('routerApiPassword'),
  queryRouterProfileButton: document.getElementById('queryRouterProfileButton'),
  routerApiStatus: document.getElementById('routerApiStatus'),
  routerWanValue: document.getElementById('routerWanValue'),
  systemDnsValue: document.getElementById('systemDnsValue'),
  upstreamDnsValue: document.getElementById('upstreamDnsValue'),
  refreshNetworkProfileButton: document.getElementById('refreshNetworkProfileButton'),
  lastUpdated: document.getElementById('lastUpdated'),
  respondedStat: document.getElementById('respondedStat'),
  respondedTotal: document.querySelector('.stat-blue .stat-unit'),
  bestDnsStat: document.getElementById('bestDnsStat'),
  bestDnsName: document.getElementById('bestDnsName'),
  copyBestDnsButton: document.getElementById('copyBestDnsButton'),
  bestPingStat: document.getElementById('bestPingStat'),
  bestPingName: document.getElementById('bestPingName'),
  medianDnsStat: document.getElementById('medianDnsStat'),
  dnsP95Stat: document.getElementById('dnsP95Stat'),
  dnsJitterStat: document.getElementById('dnsJitterStat'),
  icmpLossStat: document.getElementById('icmpLossStat'),
  chartPanel: document.getElementById('chartPanel'),
  latencyChart: document.getElementById('latencyChart'),
  tableDescription: document.getElementById('tableDescription'),
  resultsBody: document.getElementById('resultsBody'),
  resultFilterButtons: document.querySelectorAll('[data-result-filter]'),
  retryFailedButton: document.getElementById('retryFailedButton'),
  networkNotice: document.getElementById('networkNotice'),
  diagnosticsButton: document.getElementById('diagnosticsButton'),
  diagnosticsPanel: document.getElementById('diagnosticsPanel'),
  diagnosticsLastUpdated: document.getElementById('diagnosticsLastUpdated'),
  diagnosticSystemStatus: document.getElementById('diagnosticSystemStatus'),
  diagnosticSystemDetails: document.getElementById('diagnosticSystemDetails'),
  diagnosticConfiguredDns: document.getElementById('diagnosticConfiguredDns'),
  diagnosticUpstreamDns: document.getElementById('diagnosticUpstreamDns'),
  diagnosticConclusion: document.getElementById('diagnosticConclusion'),
  diagnosticHints: document.getElementById('diagnosticHints'),
  diagnosticTargets: document.getElementById('diagnosticTargets'),
  closeDiagnosticsButton: document.getElementById('closeDiagnosticsButton'),
  exportReportButton: document.getElementById('exportReportButton'),
  includePublicIpInReport: document.getElementById('includePublicIpInReport'),
  supportReportDialog: document.getElementById('supportReportDialog'),
  includeReportResolverAddresses: document.getElementById('includeReportResolverAddresses'),
  includeReportSystemDns: document.getElementById('includeReportSystemDns'),
  includeReportQueryDomain: document.getElementById('includeReportQueryDomain'),
  supportReportPreview: document.getElementById('supportReportPreview'),
  copySupportReportButton: document.getElementById('copySupportReportButton'),
  downloadSupportReportButton: document.getElementById('downloadSupportReportButton'),
  closeSupportReportButton: document.getElementById('closeSupportReportButton'),
  sortButton: document.getElementById('sortButton'),
  sortHeaderButtons: document.querySelectorAll('[data-sort-key]'),
  exportButton: document.getElementById('exportButton'),
  providerDialog: document.getElementById('providerDialog'),
  providerDialogKicker: document.getElementById('providerDialogKicker'),
  providerDialogTitle: document.getElementById('providerDialogTitle'),
  providerDialogBody: document.getElementById('providerDialogBody'),
  closeProviderDialogButton: document.getElementById('closeProviderDialogButton'),
  toast: document.getElementById('toast'),
  queryDomain: document.getElementById('queryDomain'),
  recordType: document.getElementById('recordType'),
  attempts: document.getElementById('attempts'),
  timeoutMs: document.getElementById('timeoutMs'),
  testMode: document.getElementById('testMode'),
  concurrency: document.getElementById('concurrency'),
  dnsTransportMode: document.getElementById('dnsTransportMode'),
  warmupDns: document.getElementById('warmupDns'),
  cacheProbe: document.getElementById('cacheProbe'),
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
    'Таймаут DNS-запроса по UDP/53.': 'UDP/53 DNS query timed out.',
    'Таймаут DNS-запроса по TCP/53.': 'TCP/53 DNS query timed out.',
    'TCP/53: соединение установлено, но DNS-ответ не получен вовремя.': 'TCP/53 connected, but no DNS reply arrived before the timeout.',
    'TCP/53: соединение не установлено за отведённое время.': 'TCP/53 connection was not established before the timeout.',
    'UDP/53: доступ запрещён брандмауэром или системой': 'UDP/53: access denied by the firewall or operating system.',
    'TCP/53: доступ запрещён брандмауэром или системой': 'TCP/53: access denied by the firewall or operating system.',
    'UDP/53: соединение отклонено': 'UDP/53: connection refused.',
    'TCP/53: соединение отклонено': 'TCP/53: connection refused.',
    'UDP/53: сеть недоступна': 'UDP/53: network unreachable.',
    'TCP/53: сеть недоступна': 'TCP/53: network unreachable.',
    'UDP/53: узел недоступен': 'UDP/53: host unreachable.',
    'TCP/53: узел недоступен': 'TCP/53: host unreachable.',
    'UDP/53: истекло время подключения': 'UDP/53: connection timed out.',
    'TCP/53: истекло время подключения': 'TCP/53: connection timed out.',
    'Не удалось отправить DNS-запрос': 'Could not send the DNS query.',
    'Не удалось подключиться к DNS-серверу': 'Could not connect to the DNS server.',
    'Утилита ping не найдена': 'The ping utility was not found.',
    'Нет ICMP-ответа': 'No ICMP response.',
    'Передайте объект с координатами приблизительного местоположения.': 'Provide an object containing the approximate location coordinates.',
    'Координаты местоположения должны быть широтой от −90 до 90 и долготой от −180 до 180.': 'Location coordinates must use a latitude from −90 to 90 and longitude from −180 to 180.',
    'Передайте параметры теста скорости в формате JSON.': 'Provide speed-test settings as a JSON object.',
    'Выберите тестовый узел из списка доступных серверов или режим «Автоматически».': 'Choose a test node from the available-server list or select Automatic.',
    'Выбранный тестовый узел больше не отвечает на проверку доступности. Обновите список или выберите другой узел.': 'The selected test node no longer responds to availability checks. Refresh the list or choose another node.',
    'Узел отвечает на проверку, но не прошёл калибровку загрузки и отдачи. Обновите список или выберите другой узел.': 'The node responds to availability checks but could not calibrate download and upload. Refresh the list or choose another node.',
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

function renderUpdateStatus() {
  const translations = {
    starting: 'updateCheckStarting',
    checking: 'updateCheckInProgress',
    current: 'updateCheckCurrent',
    available: 'updateCheckAvailable',
    failed: 'updateCheckFailed',
    desktopOnly: 'updateDesktopOnly',
  };
  const status = state.updateCheckStatus;
  const hasUpdate = Boolean(state.latestReleaseVersion) && ['checking', 'available', 'failed'].includes(status);
  elements.updateStatus.textContent = t(translations[status] || 'updateCheckFailed', {
    version: state.latestReleaseVersion,
  });
  elements.updateStatus.classList.toggle('is-available', hasUpdate);
  elements.updateStatus.classList.toggle('is-error', status === 'failed');
  elements.checkUpdatesButton.disabled = status === 'checking' || status === 'desktopOnly';
  elements.checkUpdatesButton.hidden = status === 'desktopOnly';
  elements.openReleasesButton.hidden = !hasUpdate;
  elements.openReleasesButton.textContent = hasUpdate
    ? t('openUpdateRelease', { version: state.latestReleaseVersion })
    : t('openUpdateRelease', { version: '' });
}

function checkForAppUpdates() {
  if (state.updateCheckPromise) return state.updateCheckPromise;
  const bridge = window.dnsPulseUpdates;
  if (typeof bridge?.checkForUpdates !== 'function') {
    state.updateCheckStatus = 'desktopOnly';
    renderUpdateStatus();
    return Promise.resolve(null);
  }

  state.updateCheckStatus = 'checking';
  renderUpdateStatus();
  const request = Promise.resolve()
    .then(() => bridge.checkForUpdates())
    .then((result) => {
      const version = typeof result?.latestVersion === 'string' ? result.latestVersion : '';
      if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)
        || typeof result.updateAvailable !== 'boolean') {
        throw new Error('The update service returned an invalid release version.');
      }
      state.latestReleaseVersion = result.updateAvailable ? version : '';
      state.updateCheckStatus = result.updateAvailable ? 'available' : 'current';
      if (result.updateAvailable && state.updateAnnouncedVersion !== version) {
        state.updateAnnouncedVersion = version;
        showToast(t('updateCheckAvailable', { version }));
      }
      return result;
    })
    .catch(() => {
      state.updateCheckStatus = 'failed';
      return null;
    })
    .finally(() => {
      if (state.updateCheckPromise === request) state.updateCheckPromise = null;
      renderUpdateStatus();
    });
  state.updateCheckPromise = request;
  renderUpdateStatus();
  return request;
}

async function openAppRelease() {
  try {
    const bridge = window.dnsPulseUpdates;
    if (!state.latestReleaseVersion || typeof bridge?.openRelease !== 'function') {
      throw new Error('No release link is available.');
    }
    await bridge.openRelease(state.latestReleaseVersion);
  } catch {
    showToast(t('updateOpenFailed'), true);
  }
}

function renderExternalIp() {
  elements.externalIpValue.removeAttribute('title');
  elements.externalIpValue.textContent = state.externalIpChecked
    ? state.externalIp || t('publicIpUnavailable')
    : t('publicIpLoading');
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
  renderUpdateStatus();
  updateSortControls();
  renderNetworkProfile();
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
  renderNetworkProfile();
  if (state.diagnostics) renderDiagnostics(state.diagnostics);
  else if (state.diagnosticsError) renderDiagnostics(null);
  if (elements.supportReportDialog.open) renderSupportReportPreview();
  window.dispatchEvent(new Event('dnspulse:language-change'));
  if (elements.providerDialog.open) {
    const selectedProvider = PROVIDERS.find((provider) => provider.id === state.providerDialogProviderId) || null;
    openProviderDetails(selectedProvider, state.providerDialogCustomAddress);
  }
  if (state.isTesting) {
    const settings = readSettings();
    const mode = getModeLabel(settings.mode);
    setScanState('running', state.currentTestAutomatic
      ? t('scanAutoRunning')
      : t('scanRunning', { recordType: settings.recordType, domain: settings.domain, mode }),
    state.currentTestProgress ? t('scanProgress', state.currentTestProgress) : '');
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
    transportMode: elements.dnsTransportMode.value,
    warmup: elements.warmupDns.checked,
    cacheProbe: elements.cacheProbe.checked,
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
    transportMode: settings.transportMode,
    warmup: settings.warmup,
    cacheProbe: settings.cacheProbe,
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
      [elements.dnsTransportMode, 'transportMode'],
      [elements.autoInterval, 'intervalSeconds'],
    ];
    for (const [select, key] of mappings) {
      const value = String(saved[key] ?? '');
      if (Array.from(select.options).some((option) => option.value === value)) select.value = value;
    }
    if (typeof saved.warmup === 'boolean') elements.warmupDns.checked = saved.warmup;
    if (typeof saved.cacheProbe === 'boolean') elements.cacheProbe.checked = saved.cacheProbe;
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
    transport: t(settings.transportMode === 'independent' ? 'transportIndependentShort' : 'transportFallbackShort'),
    concurrency: settings.concurrency,
    warmup: settings.warmup ? ` · ${t('warmupShort')}` : '',
    cache: settings.cacheProbe ? ` · ${t('cacheProbeShort')}` : '',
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

function saveServerSelection() {
  try {
    localStorage.setItem(SERVER_SELECTION_STORAGE_KEY, JSON.stringify({
      selectedProviders: [...state.selectedProviders],
      favoriteProviders: [...state.favoriteProviders],
      customServers: state.customServers.map((server) => server.address),
    }));
  } catch {
    // Provider choices remain usable for this session when storage is unavailable.
  }
}

function restoreServerSelection() {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(SERVER_SELECTION_STORAGE_KEY) || 'null');
  } catch {
    return;
  }
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return;

  const knownProviderIds = new Set(PROVIDERS.map((provider) => provider.id));
  if (Array.isArray(saved.selectedProviders)) {
    state.selectedProviders = new Set(saved.selectedProviders.filter((id) => knownProviderIds.has(id)));
  }
  if (Array.isArray(saved.favoriteProviders)) {
    state.favoriteProviders = new Set(saved.favoriteProviders.filter((id) => knownProviderIds.has(id)));
  }
  if (!Array.isArray(saved.customServers)) return;

  const seenAddresses = new Set();
  for (const provider of PROVIDERS) {
    if (!state.selectedProviders.has(provider.id)) continue;
    for (const address of provider.addresses) seenAddresses.add(address.toLowerCase());
  }
  state.customServers = [];
  for (const value of saved.customServers) {
    const address = typeof value === 'string' ? value.trim() : '';
    const key = address.toLowerCase();
    if (!address || address.length > 253 || seenAddresses.has(key) || seenAddresses.size >= 96) continue;
    seenAddresses.add(key);
    state.customServers.push({ name: 'Пользовательский', address, ip: null, resolving: true, error: null });
  }
}

function normalizeProviderSearch(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
}

function filterProviders(providers, query, favoriteProviderIds, favoritesOnly) {
  const tokens = normalizeProviderSearch(query).trim().split(/\s+/).filter(Boolean);
  return providers.filter((provider) => {
    if (favoritesOnly && !favoriteProviderIds.has(provider.id)) return false;
    if (!tokens.length) return true;
    const haystack = normalizeProviderSearch([
      getProviderName(provider), provider.name, provider.nameRu, provider.nameEn, provider.short,
      ...(provider.addresses || []), ...(provider.addressesV6 || []),
    ].filter(Boolean).join(' '));
    return tokens.every((token) => haystack.includes(token));
  });
}

function getVisibleProviders() {
  return filterProviders(PROVIDERS, elements.providerSearch.value, state.favoriteProviders, state.showFavoritesOnly);
}

function applyProviderFilters() {
  const visibleProviders = getVisibleProviders();
  const visibleIds = new Set(visibleProviders.map((provider) => provider.id));
  for (const card of elements.providerList.querySelectorAll('[data-provider-card]')) {
    card.hidden = !visibleIds.has(card.dataset.providerCard);
  }
  const emptyMessage = elements.providerList.querySelector('[data-provider-empty]');
  if (emptyMessage) {
    emptyMessage.hidden = visibleProviders.length > 0;
    emptyMessage.textContent = state.showFavoritesOnly && !state.favoriteProviders.size && !normalizeProviderSearch(elements.providerSearch.value).trim()
      ? t('providerNoFavorites')
      : t('providerNoSearchResults');
  }
  elements.providerFilterCount.textContent = t('showingProviders', { visible: visibleProviders.length, total: PROVIDERS.length });
  elements.favoritesFilterButton.setAttribute('aria-pressed', String(state.showFavoritesOnly));
  elements.favoritesFilterButton.classList.toggle('is-active', state.showFavoritesOnly);
  const allVisibleSelected = visibleProviders.length > 0 && visibleProviders.every((provider) => state.selectedProviders.has(provider.id));
  elements.selectAllButton.disabled = visibleProviders.length === 0;
  elements.selectAllButton.textContent = t(allVisibleSelected ? 'deselectVisible' : 'selectVisible');
}

function toggleVisibleProviderSelection() {
  const visibleProviders = getVisibleProviders();
  if (!visibleProviders.length) return;
  const shouldDeselect = visibleProviders.every((provider) => state.selectedProviders.has(provider.id));
  for (const provider of visibleProviders) {
    if (shouldDeselect) state.selectedProviders.delete(provider.id);
    else state.selectedProviders.add(provider.id);
  }
  saveServerSelection();
  renderProviders();
  updateSelectedCount();
  markSettingsChanged();
  window.dispatchEvent(new Event('dnspulse:servers-change'));
}

function getSelectedServers() {
  const servers = [];
  for (const provider of PROVIDERS) {
    if (!state.selectedProviders.has(provider.id)) continue;
    for (const address of provider.addresses) servers.push({ name: getProviderName(provider), address });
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
    const favorite = state.favoriteProviders.has(provider.id);
    const providerName = getProviderName(provider);
    const providerLogo = provider.icon === 'dns'
      ? `<span class="provider-logo provider-logo-fallback" aria-hidden="true">${escapeHtml(provider.short)}</span>`
      : `<img class="provider-logo" src="/icons/${provider.icon}.svg" alt="" aria-hidden="true">`;
    const infoLabel = t('providerInfoButton', { name: providerName });
    const favoriteLabel = t(favorite ? 'unmarkFavorite' : 'markFavorite', { name: providerName });
    return `<div class="provider-card${selected ? ' is-selected' : ''}" data-provider-card="${provider.id}">
      <label class="provider-label" for="provider-${provider.id}" title="${escapeHtml(providerName)}">
        <input id="provider-${provider.id}" type="checkbox" data-provider="${provider.id}" ${selected ? 'checked' : ''}>
        <span class="provider-check" aria-hidden="true"></span>
        ${providerLogo}
        <span class="provider-copy"><strong>${escapeHtml(providerName)}</strong><small class="provider-addresses" title="${escapeHtml(provider.addresses.join(' · '))}">${escapeHtml(provider.addresses.join(' · '))}</small></span>
      </label>
      <div class="provider-actions">
        <button class="provider-favorite-button${favorite ? ' is-favorite' : ''}" type="button" data-provider-favorite="${provider.id}" aria-pressed="${favorite}" aria-label="${escapeHtml(favoriteLabel)}" title="${escapeHtml(favoriteLabel)}">★</button>
        <button class="provider-info-button" type="button" data-provider-info="${provider.id}" aria-label="${escapeHtml(infoLabel)}" title="${escapeHtml(infoLabel)}">i</button>
      </div>
    </div>`;
  }).join('') + `<div class="provider-empty" data-provider-empty hidden></div>`;

  elements.providerList.querySelectorAll('input[data-provider]').forEach((checkbox) => {
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) state.selectedProviders.add(checkbox.dataset.provider);
      else state.selectedProviders.delete(checkbox.dataset.provider);
      checkbox.closest('.provider-card').classList.toggle('is-selected', checkbox.checked);
      saveServerSelection();
      updateSelectedCount();
      markSettingsChanged();
      window.dispatchEvent(new Event('dnspulse:servers-change'));
    });
  });
  elements.providerList.querySelectorAll('[data-provider-favorite]').forEach((button) => {
    button.addEventListener('click', () => {
      const provider = PROVIDERS.find((item) => item.id === button.dataset.providerFavorite);
      if (!provider) return;
      if (state.favoriteProviders.has(provider.id)) state.favoriteProviders.delete(provider.id);
      else state.favoriteProviders.add(provider.id);
      const favorite = state.favoriteProviders.has(provider.id);
      const label = t(favorite ? 'unmarkFavorite' : 'markFavorite', { name: getProviderName(provider) });
      button.classList.toggle('is-favorite', favorite);
      button.setAttribute('aria-pressed', String(favorite));
      button.setAttribute('aria-label', label);
      button.title = label;
      saveServerSelection();
      applyProviderFilters();
    });
  });
  elements.providerList.querySelectorAll('[data-provider-info]').forEach((button) => {
    button.addEventListener('click', () => {
      const provider = PROVIDERS.find((item) => item.id === button.dataset.providerInfo);
      if (provider) openProviderDetails(provider);
    });
  });
  applyProviderFilters();
}

function renderCustomTags() {
  elements.customTags.innerHTML = state.customServers.map((item, index) => {
    const hint = item.resolving ? t('customResolving') : (item.ip ? `→ ${item.ip}` : (item.error ? t('ipNotFound') : t('customAdded')));
    const hasError = Boolean(item.error);
    const removeLabel = t('removeAddressAria', { address: item.address });
    const infoLabel = t('providerInfoButton', { name: item.address });
    return `<span class="custom-tag" title="${escapeHtml(item.address)}${item.ip ? ` → ${escapeHtml(item.ip)}` : ''}">
      <span class="custom-tag-text">${escapeHtml(item.address)}</span>
      <small${hasError ? ' class="dns-error"' : ''}>${escapeHtml(hint)}</small>
      <button class="custom-info-button" type="button" data-custom-info="${escapeHtml(item.address)}" aria-label="${escapeHtml(infoLabel)}" title="${escapeHtml(infoLabel)}">i</button>
      <button class="remove-tag" type="button" data-remove-custom="${index}" aria-label="${escapeHtml(removeLabel)}" title="${escapeHtml(t('removeTitle'))}">×</button>
    </span>`;
  }).join('');
  elements.customTags.querySelectorAll('[data-remove-custom]').forEach((button) => {
    button.addEventListener('click', () => {
      state.customServers.splice(Number(button.dataset.removeCustom), 1);
      saveServerSelection();
      renderCustomTags();
      updateSelectedCount();
      markSettingsChanged();
      window.dispatchEvent(new Event('dnspulse:servers-change'));
    });
  });
  elements.customTags.querySelectorAll('[data-custom-info]').forEach((button) => {
    button.addEventListener('click', () => openProviderDetails(null, button.dataset.customInfo));
  });
}

function updateSelectedCount() {
  const count = getSelectedServers().length;
  const exceedsLimit = count > 96;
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
  applyProviderFilters();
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
  const key = keys[provider.id];
  if (key) return t(key);
  return state.language === 'en' ? (provider.nameEn || provider.name) : (provider.nameRu || provider.name);
}

function openProviderDetails(provider, customAddress = '') {
  state.providerDialogProviderId = provider?.id || null;
  state.providerDialogCustomAddress = customAddress;
  const name = provider ? getProviderName(provider) : t('customServer');
  const addresses = provider?.addresses || (customAddress ? [customAddress] : []);
  const dohUrl = provider?.dohUrl || '';
  const dotHostname = provider?.dotHostname || '';
  const encryptedEndpoint = (label, value) => {
    const content = value
      ? `<span class="provider-endpoint-value"><code>${escapeHtml(value)}</code><button class="provider-endpoint-copy" type="button" data-copy-endpoint="${escapeHtml(value)}" aria-label="${escapeHtml(t('copyDnsEndpoint', { endpoint: value }))}" title="${escapeHtml(t('copyDnsEndpoint', { endpoint: value }))}">⧉</button></span>`
      : `<code>${escapeHtml(t('endpointNotCatalogued'))}</code>`;
    return `<div class="provider-protocol-row"><span>${escapeHtml(label)}</span>${content}</div>`;
  };
  const addressList = addresses.length
    ? addresses.map((address) => {
      const copyLabel = t('copyDnsAddress', { address });
      return `<span class="provider-address-item"><code class="provider-address-chip">${escapeHtml(address)}</code><button class="provider-address-copy" type="button" data-copy-address="${escapeHtml(address)}" aria-label="${escapeHtml(copyLabel)}" title="${escapeHtml(copyLabel)}">⧉</button></span>`;
    }).join('')
    : `<span>${escapeHtml(t('endpointNotCatalogued'))}</span>`;
  const windowsInstructions = provider
    ? (dohUrl ? t('windowsSetupWithDoh') : t('windowsSetupNoDoh'))
    : t('customProviderDetails');
  const androidInstructions = provider
    ? (dotHostname ? t('androidSetupWithDot', { hostname: dotHostname }) : t('androidSetupNoDot'))
    : t('customProviderDetails');

  elements.providerDialogTitle.textContent = name;
  elements.providerDialogBody.innerHTML = `<section class="provider-info-section">
      <h3>${escapeHtml(t('plainDnsLabel'))}</h3>
      <p class="provider-info-muted">${escapeHtml(t('providerAddressesLabel'))}</p>
      <div class="provider-address-list">${addressList}</div>
    </section>
    <section class="provider-info-section">
      <h3>${escapeHtml(t('encryptedDnsLabel'))}</h3>
      ${encryptedEndpoint(t('dohLabel'), dohUrl)}
      ${encryptedEndpoint(t('dotLabel'), dotHostname)}
      <p class="provider-info-muted">${escapeHtml(t(provider ? 'encryptionNote' : 'customProviderDetails'))}</p>
      ${provider?.id === 'controld-uncensored' ? `<p class="provider-circumvention-note">${escapeHtml(t('controlDUncensoredNote'))}</p>` : ''}
    </section>
    <div class="provider-setup-grid">
      <section class="provider-setup-card"><h3>${escapeHtml(t('windowsSetupTitle'))}</h3><p>${escapeHtml(windowsInstructions)}</p></section>
      <section class="provider-setup-card"><h3>${escapeHtml(t('androidSetupTitle'))}</h3><p>${escapeHtml(androidInstructions)}</p></section>
    </div>`;
  if (typeof elements.providerDialog.showModal === 'function') {
    if (!elements.providerDialog.open) elements.providerDialog.showModal();
  } else {
    elements.providerDialog.setAttribute('open', '');
  }
}

function markSettingsChanged() {
  if (!state.results.length || state.isTesting || !state.lastTestSignature) return;
  if (getTestSignature() === state.lastTestSignature) {
    if (state.lastTestStatus) setScanState('done', state.lastTestStatus, state.lastTestDuration);
    return;
  }
  if (getSelectedServers().length > 96) {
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

function median(values) {
  const sorted = values.filter(Number.isFinite).slice().sort((left, right) => left - right);
  if (!sorted.length) return null;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

function percentile(values, percentage) {
  const sorted = values.filter(Number.isFinite).slice().sort((left, right) => left - right);
  if (!sorted.length) return null;
  const rank = Math.max(0, Math.min(1, percentage / 100)) * (sorted.length - 1);
  const lower = Math.floor(rank);
  const upper = Math.ceil(rank);
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (rank - lower);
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

function isDnsResolutionSuccess(metric) {
  if (!metric?.responded || metric.truncated || metric.mixedResults || metric.transportInconsistent) return false;
  if (Number.isInteger(metric.rcode) && metric.rcode !== 0) return false;
  if (Number.isInteger(metric.answerCount) && metric.answerCount === 0) return false;
  if (typeof metric.resolutionSucceeded === 'boolean') return metric.resolutionSucceeded;
  return true;
}

function resultStatus(result) {
  if (result.error) return { className: 'status-offline', label: t('statusIpNotFound') };
  const dnsTested = Boolean(result.dns?.tested);
  const pingTested = Boolean(result.ping?.tested);
  if (result.routeAvailable === false || result.dns?.skipped || result.ping?.skipped) {
    return { className: 'status-pending', label: t('statusFamilySkipped') };
  }
  if (dnsTested && result.dns?.responded && result.dns?.truncated) return { className: 'status-partial', label: t('statusDnsTruncated') };
  if (dnsTested && result.dns?.transportInconsistent) return { className: 'status-partial', label: t('statusDnsTransportMismatch') };
  if (dnsTested && result.dns?.responded && result.dns?.mixedResults) return { className: 'status-partial', label: t('statusDnsMixed') };
  if (dnsTested && isDnsResolutionSuccess(result.dns)) return { className: 'status-online', label: t('statusDnsAvailable') };
  if (dnsTested && result.dns?.responded && result.dns?.rcode === 0 && result.dns?.answerCount === 0) {
    return { className: 'status-partial', label: t('statusDnsNoRecord') };
  }
  if (dnsTested && result.dns?.responded) {
    const label = result.dns.rcode === 3
      ? t('statusDnsNxDomain')
      : t('statusDnsError', { error: result.dns.rcodeName || t('statusError') });
    return { className: 'status-partial', label };
  }
  if (pingTested && result.ping?.reachable) return { className: dnsTested ? 'status-partial' : 'status-online', label: dnsTested ? t('statusPingOnly') : t('statusPingAvailable') };
  if (!dnsTested && !pingTested) return { className: 'status-pending', label: t('statusNotChecked') };
  return { className: 'status-offline', label: dnsTested && pingTested ? t('statusNoAnswer') : (dnsTested ? t('statusNoDnsReply') : t('statusNoPingReply')) };
}

function sortedResults(results = state.results) {
  const key = state.sorting;
  const direction = state.sortDirection === 'desc' ? -1 : 1;
  return [...results].sort((a, b) => {
    const aValue = key === 'dns' ? a.dns?.ms : a.ping?.ms;
    const bValue = key === 'dns' ? b.dns?.ms : b.ping?.ms;
    const aUsable = Number.isFinite(aValue) && (key === 'dns' ? (a.dns?.tested && a.dns?.responded) : (a.ping?.tested && a.ping?.reachable));
    const bUsable = Number.isFinite(bValue) && (key === 'dns' ? (b.dns?.tested && b.dns?.responded) : (b.ping?.tested && b.ping?.reachable));
    if (aUsable && bUsable) return (aValue - bValue) * direction;
    if (aUsable) return -1;
    if (bUsable) return 1;
    return a.address.localeCompare(b.address);
  });
}

function matchesResultFilter(result, filter) {
  if (filter === 'all') return true;
  if (!result.dns?.tested) return false;
  const resolved = isDnsResolutionSuccess(result.dns);
  return filter === 'responding' ? resolved : !resolved;
}

function filterResultRows(results, filter = state.resultFilter) {
  return results.filter((result) => matchesResultFilter(result, filter));
}

function setResultFilter(filter) {
  const activeMode = state.isTesting ? state.currentTestMode : state.lastSettings.mode;
  if (!['all', 'responding', 'no-response'].includes(filter) || activeMode === 'ping') return;
  state.resultFilter = filter;
  updateResultFilterControls();
  renderTable();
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
  if (state.lastSettings.mode === 'ping') return t('resultDescriptionPing', { count: serverCount });
  return t('resultDescription', {
    count: serverCount,
    recordType: state.lastSettings.recordType,
    domain: state.lastSettings.domain,
    repeat,
  });
}

function updateLastUpdated() {
  const key = state.lastSettings.mode === 'ping' ? 'lastUpdatedPing' : 'lastUpdated';
  elements.lastUpdated.textContent = state.lastCheckedAt
    ? t(key, { time: formatDate(state.lastCheckedAt) })
    : t('lastUpdatedInitial');
}

function getBestDnsResult(results = state.results) {
  return results.reduce((best, result) => {
    if (!result.dns?.tested || !isDnsResolutionSuccess(result.dns) || !Number.isFinite(result.dns.ms)) return best;
    return !best || result.dns.ms < best.dns.ms ? result : best;
  }, null);
}

function renderStats() {
  const count = state.results.length;
  const dnsTested = state.lastSettings.mode !== 'ping';
  const pingTested = state.lastSettings.mode !== 'dns';
  const dnsResponded = state.results.filter((result) => result.dns?.tested && result.dns?.responded);
  const dnsEligibleCount = state.results.filter((result) => result.dns?.tested && !result.dns?.skipped).length;
  const pings = state.results.filter((result) => result.ping?.tested && result.ping?.reachable && Number.isFinite(result.ping.ms));
  const dnsWithTime = dnsResponded.filter((result) => isDnsResolutionSuccess(result.dns) && Number.isFinite(result.dns.ms));
  const bestDns = getBestDnsResult(dnsWithTime);
  const bestPing = pings.reduce((best, result) => !best || result.ping.ms < best.ping.ms ? result : best, null);
  const dnsSamples = dnsWithTime.flatMap((result) => (
    Array.isArray(result.dns.samplesMs) && result.dns.samplesMs.length ? result.dns.samplesMs : [result.dns.ms]
  ));
  const medianDnsMs = median(dnsSamples);
  const dnsP95Ms = percentile(dnsSamples, 95);
  const dnsJitterMs = state.lastSettings.attempts > 1
    ? median(dnsWithTime.map((result) => result.dns.jitterMs).filter(Number.isFinite))
    : null;
  const packetLoss = median(state.results
    .filter((result) => result.ping?.tested && Number.isFinite(result.ping.lossPercent))
    .map((result) => result.ping.lossPercent));

  elements.respondedStat.textContent = dnsTested ? String(dnsResponded.length) : '—';
  elements.respondedTotal.textContent = dnsTested ? `/ ${dnsEligibleCount}` : '/ —';
  elements.bestDnsStat.textContent = dnsTested && bestDns ? formatMs(bestDns.dns.ms) : '—';
  elements.bestDnsName.textContent = !dnsTested
    ? t('dnsRequestDisabled')
    : (bestDns ? `${getLocalizedResultName(bestDns)} · ${bestDns.address}` : (count ? t('noDnsAnswers') : t('waitingMeasurements')));
  elements.copyBestDnsButton.disabled = !dnsTested || !bestDns;
  elements.bestPingStat.textContent = pingTested && bestPing ? formatMs(bestPing.ping.ms) : '—';
  elements.bestPingName.textContent = !pingTested
    ? t('icmpDisabled')
    : (bestPing ? `${getLocalizedResultName(bestPing)} · ${bestPing.address}` : (count ? t('icmpNoAnswer') : t('icmpMayBeDisabled')));
  elements.medianDnsStat.textContent = !dnsTested || medianDnsMs === null ? '—' : formatMs(medianDnsMs);
  elements.dnsP95Stat.textContent = !dnsTested || dnsP95Ms === null ? '—' : formatMs(dnsP95Ms);
  elements.dnsJitterStat.textContent = !dnsTested || dnsJitterMs === null ? '—' : formatMs(dnsJitterMs);
  elements.icmpLossStat.textContent = !pingTested || packetLoss === null ? '—' : formatMs(packetLoss, 0);
  renderChart(dnsWithTime);
}

function renderChart(results) {
  if (!results.length) {
    const dnsDisabled = state.lastSettings.mode === 'ping';
    const message = dnsDisabled ? t('chartNeedsDns') : t('chartNoDns');
    const detail = dnsDisabled ? '' : t('chartNoDnsDetail');
    const action = `<button class="chart-diagnostics-button" type="button" data-open-diagnostics>${escapeHtml(t('chartDiagnoseAction'))}</button>`;
    elements.latencyChart.innerHTML = `<div class="chart-empty-state">
      <span class="chart-empty-icon" aria-hidden="true">${dnsDisabled ? '↗' : '!'}</span>
      <div class="chart-empty-copy"><strong>${escapeHtml(message)}</strong>${detail ? `<p>${escapeHtml(detail)}</p>` : ''}</div>
      ${action}
    </div>`;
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
    const transport = t(group.fastest.dns.transport === 'tcp' ? 'dnsTransportTcp' : 'dnsTransportUdp');
    const title = t('chartItemTitle', { name, address: addresses, time: formatMs(group.fastest.dns.ms), transport });
    return `<div class="chart-item" title="${escapeHtml(title)}">
      <div class="chart-item-top"><span class="chart-name">${escapeHtml(label)}</span><span class="chart-value">${formatMs(group.fastest.dns.ms)} · ${escapeHtml(transport)}</span></div>
      <div class="chart-track"><div class="chart-fill" style="width:${width}%"></div></div>
    </div>`;
  }).join('');
}

function getMetricFailureLabel(metric, kind) {
  const code = String(metric?.errorCode || '').toUpperCase();
  if (code === 'TIMEOUT' || code === 'ETIMEDOUT') return t('diagStatusTimeout');
  if (code === 'TCP_CONNECT_TIMEOUT') return t('diagStatusTcpConnectTimeout');
  if (code === 'TCP_RESPONSE_TIMEOUT') return t('diagStatusTcpResponseTimeout');
  if (code === 'ECONNREFUSED') return t('diagStatusRefused');
  if (code === 'ENETUNREACH') return t('diagStatusNetwork');
  if (code === 'EHOSTUNREACH') return t('diagStatusHost');
  if (code === 'EACCES' || code === 'EPERM') return t('diagStatusAccess');
  if (code === 'PING_NOT_FOUND' || code === 'ENOENT') return t('diagStatusNotFound');
  if (code === 'ENOTFOUND') return t('diagStatusNameNotFound');
  if (code === 'EAI_AGAIN') return t('diagStatusTemporaryDns');
  if (code === 'NO_REPLY') return t('diagStatusNoReply');
  if (code.startsWith('RCODE_')) {
    return t('diagStatusRcode', { rcode: metric.rcodeName || code.slice(6) });
  }
  if (metric?.error) {
    const raw = translateBackendError(metric.error);
    if (raw !== metric.error) return raw;
  }
  if (code) return t('diagStatusOther', { code });
  return kind === 'ping' ? t('diagStatusNoReply') : t('diagStatusTimeout');
}

function getMetricFailureDisplay(metric, kind) {
  const label = getMetricFailureLabel(metric, kind);
  const code = String(metric?.errorCode || '').trim();
  return code && !label.includes(code) ? `${label} (${code})` : label;
}

function getMetricFailureTooltip(metric, kind) {
  const label = getMetricFailureDisplay(metric, kind);
  const message = translateBackendError(metric?.error);
  return message && message !== label ? `${label} · ${message}` : label;
}

function getDnsResponseCodeDetail(metric) {
  const code = String(metric?.errorCode || (Number.isInteger(metric?.rcode) ? `RCODE_${metric.rcode}` : ''));
  const rcode = metric?.rcodeName || (Number.isInteger(metric?.rcode) ? `RCODE ${metric.rcode}` : 'RCODE');
  return t('dnsRcodeDetail', { rcode, code });
}

function getDnsTransportOutcome(metric) {
  if (!metric?.responded) return getMetricFailureDisplay(metric, 'dns');
  if (metric.truncated) return t('dnsTruncatedFlag');
  if (metric.transportInconsistent) return t('statusDnsTransportMismatch');
  if (metric.mixedResults) return t('statusDnsMixed');
  if (Number.isInteger(metric.rcode) && metric.rcode !== 0) return getDnsResponseCodeDetail(metric);
  if (metric.answerCount === 0) return t('dnsNoRecordDetail');
  if (metric.resolutionSucceeded === false) return t('statusDnsMixed');
  return t('diagStatusReplyNoTime');
}

function getDnsTransportDetail(metric, transport) {
  const label = t(transport === 'tcp' ? 'dnsTransportTcp' : 'dnsTransportUdp');
  return `${label}: ${getDnsTransportOutcome(metric)}`;
}

function getDnsSummaryOutcome(metric) {
  if (!metric?.responded) return metric?.errorCode || t('noReply');
  if (metric.truncated) return t('dnsTruncatedFlag');
  if (metric.transportInconsistent) return t('statusDnsTransportMismatch');
  if (metric.mixedResults) return t('statusDnsMixed');
  if (Number.isInteger(metric.rcode) && metric.rcode !== 0) return metric.rcodeName || `RCODE_${metric.rcode}`;
  if (metric.answerCount === 0) return 'NOERROR · no records';
  if (metric.resolutionSucceeded === false) return t('statusDnsMixed');
  return Number.isFinite(metric.ms) ? `${formatMs(metric.ms)} ${t('milliseconds')}` : 'NOERROR';
}

function getDnsMetricExtras(metric) {
  const extras = [];
  const checks = metric?.transportMode === 'independent' && metric.transportChecks
    ? [['udp', metric.transportChecks.udp], ['tcp', metric.transportChecks.tcp]]
    : [['', metric]];
  for (const [transport, check] of checks) {
    const prefix = transport ? `${t(transport === 'tcp' ? 'dnsTransportTcp' : 'dnsTransportUdp')} ` : '';
    if (metric?.transportMode === 'independent' && Number.isFinite(check?.p95Ms)) extras.push(`${prefix}${t('metricP95', { time: formatMs(check.p95Ms) })}`);
    if (Number.isFinite(check?.jitterMs)) extras.push(`${prefix}${t('metricJitter', { time: formatMs(check.jitterMs) })}`);
    if (check?.replyOutcomes && Object.keys(check.replyOutcomes).length > 1) {
      const outcomes = Object.entries(check.replyOutcomes).map(([name, count]) => `${name} ×${count}`).join(', ');
      extras.push(t('dnsReplyOutcomes', { transport: prefix.trim() || t('dnsTransportUdp'), outcomes }));
    }
  }
  if (Number.isFinite(metric?.retryCount) && metric.retryCount > 0) {
    extras.push(t('dnsRetryDetail', { count: metric.retryCount }));
  }
  if (metric?.warmup?.attempted) {
    const result = metric.warmup.responded
      ? `${metric.warmup.rcodeName || 'NOERROR'}${Number.isFinite(metric.warmup.ms) ? ` · ${formatMs(metric.warmup.ms)} ${t('milliseconds')}` : ''}`
      : (metric.warmup.errorCode || t('noReply'));
    extras.push(t('dnsWarmupDetail', { result }));
  }
  if (metric?.cacheComparison?.cacheHit) {
    extras.push(t('dnsCacheCompareDetail', {
      hit: getDnsSummaryOutcome(metric.cacheComparison.cacheHit),
      miss: getDnsSummaryOutcome(metric.cacheComparison.cacheMiss),
    }));
  } else if (metric?.cacheComparison?.errorCode) {
    extras.push(metric.cacheComparison.errorCode);
  }
  return extras;
}

function formatMetric(metric, kind) {
  if (!metric?.tested) return { text: '—', className: 'latency-muted', title: t('metricNotRun') };
  if (metric.skipped) {
    const family = metric.family || '—';
    const detailText = metric.errorCode === 'NO_ROUTE_FOR_FAMILY'
      ? t('familyRouteUnavailable', { family })
      : (metric.error || t('statusFamilySkipped'));
    return { text: t('statusFamilySkipped'), detailText, className: 'latency-muted', title: detailText };
  }

  if (kind === 'dns' && metric.transportMode === 'independent' && metric.transportChecks) {
    const checks = metric.transportChecks;
    const shortOutcome = (check) => {
      if (!check?.responded) return getMetricFailureDisplay(check || {}, 'dns');
      const time = Number.isFinite(check.ms) ? `${formatMs(check.ms)} ${t('milliseconds')}` : t('answer');
      if (check.truncated) return `${time} · ${t('dnsTruncatedFlag')}`;
      if (check.transportInconsistent) return `${time} · ${t('statusDnsTransportMismatch')}`;
      if (check.mixedResults) return `${time} · ${t('statusDnsMixed')}`;
      if (Number.isInteger(check.rcode) && check.rcode !== 0) return `${time} · ${check.rcodeName || `RCODE_${check.rcode}`}`;
      if (check.answerCount === 0) return `${time} · NOERROR`;
      if (check.resolutionSucceeded === false) return `${time} · ${t('statusDnsMixed')}`;
      return time;
    };
    const udpSuccess = isDnsResolutionSuccess(checks.udp);
    const tcpSuccess = isDnsResolutionSuccess(checks.tcp);
    const replies = [checks.udp, checks.tcp].some((check) => check?.responded);
    const udpRange = Number.isFinite(checks.udp?.minMs) && Number.isFinite(checks.udp?.maxMs)
      ? `${t('dnsTransportUdp')} ${t('metricRange', { min: formatMs(checks.udp.minMs), max: formatMs(checks.udp.maxMs) })}`
      : '';
    const tcpRange = Number.isFinite(checks.tcp?.minMs) && Number.isFinite(checks.tcp?.maxMs)
      ? `${t('dnsTransportTcp')} ${t('metricRange', { min: formatMs(checks.tcp.minMs), max: formatMs(checks.tcp.maxMs) })}`
      : '';
    const detailParts = [
      t('dnsIndependentDetail', {
        udp: getDnsTransportOutcome(checks.udp),
        tcp: getDnsTransportOutcome(checks.tcp),
      }),
      ...getDnsMetricExtras(metric),
    ].filter(Boolean);
    const className = udpSuccess && tcpSuccess
      ? 'dns-good'
      : (udpSuccess || tcpSuccess ? 'dns-warning' : (replies ? 'dns-error' : 'dns-failed'));
    return {
      text: `${t('dnsTransportUdp')}: ${shortOutcome(checks.udp)} · ${t('dnsTransportTcp')}: ${shortOutcome(checks.tcp)}`,
      detailText: detailParts.join(' · '),
      rangeText: [udpRange, tcpRange].filter(Boolean).join(' · '),
      className,
      title: detailParts.join(' · '),
    };
  }

  const responded = kind === 'dns' ? metric.responded : metric.reachable;
  if (!responded) {
    if (kind === 'dns' && metric.tcpFallback) {
      const isTimeout = (code) => ['TIMEOUT', 'ETIMEDOUT', 'TCP_CONNECT_TIMEOUT', 'TCP_RESPONSE_TIMEOUT'].includes(code);
      const udpCode = String(metric.errorCode || '').toUpperCase();
      const tcpCode = String(metric.tcpFallback.errorCode || '').toUpperCase();
      const bothTimedOut = isTimeout(udpCode) && isTimeout(tcpCode);
      const text = t(bothTimedOut ? 'dnsBothTimedOut' : 'dnsBothFailed');
      const detailText = [
        getDnsTransportDetail(metric, 'udp'),
        getDnsTransportDetail(metric.tcpFallback, 'tcp'),
        ...getDnsMetricExtras(metric),
      ].filter(Boolean).join(' · ');
      const title = [t('dnsBothFailedDetail', {
        udp: getMetricFailureTooltip(metric, 'dns'),
        tcp: getMetricFailureTooltip(metric.tcpFallback, 'dns'),
      }), ...getDnsMetricExtras(metric)].filter(Boolean).join(' · ');
      return { text, detailText, className: 'dns-failed', title };
    }
    const text = getMetricFailureDisplay(metric, kind);
    const translated = translateBackendError(metric.error);
    const extras = kind === 'dns' ? getDnsMetricExtras(metric) : [];
    const detailText = [kind === 'dns' && metric.error ? translated : '', ...extras].filter(Boolean).join(' · ');
    const title = [getMetricFailureTooltip(metric, kind), ...extras].filter(Boolean).join(' · ');
    return { text, detailText, className: kind === 'dns' ? 'dns-failed' : 'latency-muted', title };
  }
  const time = metric.display
    ? metric.display.replace(/\s*(?:ms|мс)$/i, ` ${t('milliseconds')}`)
    : (Number.isFinite(metric.ms) ? `${formatMs(metric.ms)} ${t('milliseconds')}` : t('answer'));
  const transport = kind === 'dns' && metric.transport
    ? t(metric.transport === 'tcp' ? 'dnsTransportTcp' : 'dnsTransportUdp')
    : '';
  const timeWithTransport = [time, transport, kind === 'dns' && metric.truncated ? t('dnsTruncatedLabel') : '']
    .filter(Boolean).join(' · ');
  const attempts = Number(metric.attempts) || 1;
  const hasReplyCount = Number.isInteger(metric.replies);
  const replyCount = hasReplyCount ? metric.replies : 0;
  const text = attempts > 1 && hasReplyCount ? `${timeWithTransport} · ${t('receivedCount', { received: replyCount, attempts })}` : timeWithTransport;
  const range = Number.isFinite(metric.minMs) && Number.isFinite(metric.maxMs)
    ? t('metricRange', { min: formatMs(metric.minMs), max: formatMs(metric.maxMs) })
    : '';
  const transportDetail = kind === 'dns' && transport ? `${transport}. ` : '';
  const fallbackDetail = metric.udpFallback
    ? t(metric.udpFallback.reason === 'TRUNCATED_RESPONSE' ? 'tcpFallbackTruncatedDetail' : 'tcpFallbackDetail')
    : (kind === 'dns' && metric.truncated && metric.tcpFallback ? t('tcpFallbackFailedDetail') : '');
  let detailText = '';
  if (kind === 'dns') {
    if (metric.udpFallback) {
      detailText = [getDnsTransportDetail(metric.udpFallback, 'udp'), getDnsTransportDetail(metric, 'tcp')].join(' · ');
    } else if (metric.tcpFallback) {
      detailText = [getDnsTransportDetail(metric, 'udp'), getDnsTransportDetail(metric.tcpFallback, 'tcp')].join(' · ');
    } else if (metric.truncated) {
      detailText = getDnsTransportDetail(metric, metric.transport === 'tcp' ? 'tcp' : 'udp');
    } else if (Number.isInteger(metric.rcode) && metric.rcode !== 0) {
      detailText = getDnsResponseCodeDetail(metric);
    } else if (metric.answerCount === 0) {
      detailText = t('dnsNoRecordDetail');
    } else if (metric.transportInconsistent || metric.mixedResults || metric.resolutionSucceeded === false) {
      detailText = metric.transportInconsistent ? t('statusDnsTransportMismatch') : t('statusDnsMixed');
    }
    const extras = getDnsMetricExtras(metric);
    if (extras.length) detailText = [detailText, ...extras].filter(Boolean).join(' · ');
  }
  const rangeParts = kind === 'dns' && Number.isFinite(metric.p95Ms)
    ? [range, t('metricP95', { time: formatMs(metric.p95Ms) })]
    : [range];
  return {
    text,
    detailText,
    rangeText: attempts > 1 ? rangeParts.filter(Boolean).join(' · ') : '',
    className: kind === 'dns'
      ? (metric.truncated ? 'dns-warning' : (isDnsResolutionSuccess(metric) ? 'dns-good' : (metric.responded ? 'dns-error' : 'dns-failed')))
      : '',
    title: `${fallbackDetail}${transportDetail}${attempts > 1 ? t('replyCount', { received: replyCount, attempts }) : ''}${rangeParts.filter(Boolean).join(' · ')}`.trim() || t('answer'),
  };
}
function renderStackedCell(results, formatter) {
  const items = results.map((result) => {
    const value = formatter(result);
    const detail = value.title ? `${result.address} · ${value.title}` : result.address;
    const note = value.detailText ? `<small class="result-stack-detail">${escapeHtml(value.detailText)}</small>` : '';
    const range = value.rangeText ? `<small class="result-stack-range">${escapeHtml(value.rangeText)}</small>` : '';
    return `<span class="result-stack-item ${escapeHtml(value.className || '')}" title="${escapeHtml(detail)}"><span>${escapeHtml(value.text)}</span>${note}${range}</span>`;
  });
  return results.length > 1 ? `<div class="result-stack">${items.join('')}</div>` : items[0];
}

function getGroupedStatus(results) {
  if (results.length === 1) return resultStatus(results[0]);
  const statuses = results.map(resultStatus);
  const pending = results.filter((result) => !result.error && !result.dns?.tested && !result.ping?.tested).length;
  const checked = results.length - pending;
  const responded = results.filter((result) => result.dns?.responded || result.ping?.reachable).length;
  const className = pending === results.length
    ? 'status-pending'
    : (statuses.every((status) => status.className === 'status-offline')
      ? 'status-offline'
      : (statuses.every((status) => status.className === 'status-online') ? 'status-online' : 'status-partial'));
  const label = pending === results.length
    ? t('groupWaiting', { checked, total: results.length })
    : (pending > 0
      ? t('groupProgress', { checked, total: results.length, responded })
      : (responded === 0
        ? t('groupNoResponse', { responded, total: results.length })
        : t('groupResponses', { responded, total: results.length })));
  const title = results.map((result, index) => `${result.address}: ${statuses[index].label}`).join('\n');
  return { className, label, title };
}

function metricDetailText(metric, kind) {
  if (!metric?.tested) return t('metricNotRun');
  const responded = kind === 'dns' ? metric.responded : metric.reachable;
  if (!responded) return getMetricFailureDisplay(metric, kind);
  if (kind === 'dns' && Number.isInteger(metric.rcode) && metric.rcode !== 0) return getDnsResponseCodeDetail(metric);
  if (kind === 'dns' && metric.truncated) return getDnsTransportDetail(metric, metric.transport === 'tcp' ? 'tcp' : 'udp');
  if (Number.isFinite(metric.minMs) && Number.isFinite(metric.maxMs)) {
    return t('metricRange', { min: formatMs(metric.minMs), max: formatMs(metric.maxMs) });
  }
  return Number.isFinite(metric.ms) ? `${formatMs(metric.ms)} ${t('milliseconds')}` : t('answer');
}

function renderExpandedResult(result) {
  const dns = formatMetric(result.dns, 'dns');
  const ping = formatMetric(result.ping, 'ping');
  const dnsDetail = dns.detailText || metricDetailText(result.dns, 'dns');
  return `<article class="expanded-result-card">
    <header><code>${escapeHtml(result.address)}</code><span>${escapeHtml(t('csvResolvedIp'))}: <code>${escapeHtml(result.ip || '—')}</code></span></header>
    <div class="expanded-result-metrics">
      <div class="expanded-result-metric"><span>${escapeHtml(t('columnDnsRtt'))}</span><strong class="${escapeHtml(dns.className || '')}">${escapeHtml(dns.text)}</strong><small>${escapeHtml(dnsDetail)}</small></div>
      <div class="expanded-result-metric"><span>${escapeHtml(t('columnPing'))}</span><strong class="${escapeHtml(ping.className || '')}">${escapeHtml(ping.text)}</strong><small>${escapeHtml(metricDetailText(result.ping, 'ping'))}</small></div>
    </div>
  </article>`;
}

function syncElementAttributes(current, next) {
  for (const attribute of [...current.attributes]) {
    if (!next.hasAttribute(attribute.name)) current.removeAttribute(attribute.name);
  }
  for (const attribute of [...next.attributes]) {
    if (current.getAttribute(attribute.name) !== attribute.value) current.setAttribute(attribute.name, attribute.value);
  }
}

function syncResultRow(current, next) {
  syncElementAttributes(current, next);
  const currentCells = [...current.children];
  const nextCells = [...next.children];
  const sameCellStructure = currentCells.length === nextCells.length
    && currentCells.every((cell, index) => cell.tagName === nextCells[index].tagName);
  if (sameCellStructure) {
    currentCells.forEach((cell, index) => {
      syncElementAttributes(cell, nextCells[index]);
      if (cell.innerHTML !== nextCells[index].innerHTML) cell.innerHTML = nextCells[index].innerHTML;
    });
  } else if (current.innerHTML !== next.innerHTML) {
    current.innerHTML = next.innerHTML;
  }
}

function syncResultRows(markup) {
  const parsedBody = document.createElement('tbody');
  parsedBody.innerHTML = markup;
  const candidates = [...parsedBody.rows];
  const existingRows = new Map([...elements.resultsBody.querySelectorAll('tr[data-row-key]')]
    .map((row) => [row.dataset.rowKey, row]));
  const desiredRows = candidates.map((candidate) => {
    const key = candidate.dataset.rowKey;
    const existing = key ? existingRows.get(key) : null;
    if (!existing) return candidate;
    syncResultRow(existing, candidate);
    return existing;
  });
  const desiredSet = new Set(desiredRows);
  for (const row of [...elements.resultsBody.children]) {
    if (!desiredSet.has(row)) row.remove();
  }
  desiredRows.forEach((row, index) => {
    const current = elements.resultsBody.children[index];
    if (current !== row) elements.resultsBody.insertBefore(row, current || null);
  });
}

function renderTable() {
  if (!state.results.length) {
    syncResultRows(`<tr class="empty-row"><td colspan="5"><span class="empty-state-icon">↗</span><span>${escapeHtml(t('initialResults'))}</span></td></tr>`);
    return;
  }
  const visibleResults = filterResultRows(sortedResults());
  if (!visibleResults.length) {
    syncResultRows(`<tr class="empty-row"><td colspan="5"><span class="empty-state-icon">⌕</span><span>${escapeHtml(t('noFilteredResults'))}</span></td></tr>`);
    return;
  }
  const rows = groupResultsByProvider(visibleResults).map(({ provider, results }) => {
    const first = results[0];
    const initials = provider ? provider.short : getProviderInitials(first.name, first.address);
    const providerMark = provider
      ? (provider.icon === 'dns'
        ? `<span class="server-mark server-mark-fallback" aria-hidden="true">${escapeHtml(provider.short)}</span>`
        : `<img class="server-mark server-mark-logo" src="/icons/${provider.icon}.svg" alt="" aria-hidden="true">`)
      : `<span class="server-mark">${escapeHtml(initials)}</span>`;
    const name = provider ? getProviderName(provider) : getLocalizedResultName(first);
    const addresses = results.map((result) => result.address).join(' · ');
    const status = getGroupedStatus(results);
    const expandable = Boolean(provider && results.length > 1);
    const expanded = expandable && state.expandedProviders.has(provider.id);
    const infoLabel = t('providerInfoButton', { name });
    const toggle = expandable
      ? `<button class="group-expand-button" type="button" data-toggle-provider="${provider.id}" aria-expanded="${expanded}" aria-label="${escapeHtml(t(expanded ? 'groupCollapse' : 'groupExpand'))}" title="${escapeHtml(t(expanded ? 'groupCollapse' : 'groupExpand'))}">${expanded ? '−' : '+'}</button>`
      : '';
    const infoButton = provider
      ? `<button class="server-info-button" type="button" data-provider-info="${provider.id}" aria-label="${escapeHtml(infoLabel)}" title="${escapeHtml(infoLabel)}">i</button>`
      : `<button class="server-info-button" type="button" data-custom-info="${escapeHtml(first.address)}" aria-label="${escapeHtml(infoLabel)}" title="${escapeHtml(infoLabel)}">i</button>`;
    const ipCell = renderStackedCell(results, (result) => ({ text: result.ip || '—', title: '' }));
    const pingCell = renderStackedCell(results, (result) => formatMetric(result.ping, 'ping'));
    const dnsCell = renderStackedCell(results, (result) => formatMetric(result.dns, 'dns'));
    const rowKey = provider ? `provider:${provider.id}` : `custom:${first.address.toLowerCase()}`;
    const summary = `<tr data-row-key="${escapeHtml(rowKey)}" class="provider-result-row${expanded ? ' is-expanded' : ''}">
      <td><div class="server-cell">${toggle}${providerMark}<span class="server-name-copy"><strong>${escapeHtml(name)}</strong><small class="group-addresses" title="${escapeHtml(addresses)}">${escapeHtml(addresses)}</small></span>${infoButton}</div></td>
      <td class="ip-cell">${ipCell}</td>
      <td class="latency-cell">${pingCell}</td>
      <td class="latency-cell">${dnsCell}</td>
      <td><span class="status-badge ${status.className}" title="${escapeHtml(status.title || status.label)}">${escapeHtml(status.label)}</span></td>
    </tr>`;
    const details = expanded
      ? `<tr data-row-key="provider:${provider.id}:details" class="expanded-results-row"><td colspan="5"><div class="expanded-result-list">${results.map(renderExpandedResult).join('')}</div></td></tr>`
      : '';
    return `${summary}${details}`;
  });
  syncResultRows(rows.join(''));
}

function updateSortControls() {
  const activeKey = state.sorting === 'ping' ? 'ping' : 'dns';
  const direction = state.sortDirection === 'desc' ? 'desc' : 'asc';
  const arrow = direction === 'asc' ? '↑' : '↓';
  const topLabel = t(activeKey === 'dns' ? 'sortDns' : 'sortPing').replace(/[↑↓]/, arrow);
  elements.sortButton.querySelector('span').textContent = topLabel;
  for (const button of elements.sortHeaderButtons) {
    const key = button.dataset.sortKey;
    const active = key === activeKey;
    const header = button.closest('th');
    header?.setAttribute('aria-sort', active ? (direction === 'asc' ? 'ascending' : 'descending') : 'none');
    button.setAttribute('aria-pressed', String(active));
    button.setAttribute('aria-label', t('sortMetricAria', {
      metric: t(key === 'ping' ? 'columnPing' : 'columnDnsRtt'),
      direction: t(direction === 'asc' ? 'sortAscending' : 'sortDescending'),
    }));
    const indicator = button.querySelector('.table-sort-indicator');
    if (indicator) indicator.textContent = active ? arrow : '';
  }
}

function setSorting(key, toggleDirection = true) {
  if (!['dns', 'ping'].includes(key)) return;
  if (key === state.sorting && toggleDirection) {
    state.sortDirection = state.sortDirection === 'asc' ? 'desc' : 'asc';
  } else {
    state.sorting = key;
    state.sortDirection = 'asc';
  }
  renderTable();
  updateSortControls();
}

function updateResultFilterControls() {
  for (const button of elements.resultFilterButtons) {
    const filter = button.dataset.resultFilter;
    button.setAttribute('aria-pressed', String(filter === state.resultFilter));
    const pingOnly = (state.isTesting ? state.currentTestMode : state.lastSettings.mode) === 'ping';
    button.disabled = pingOnly || !state.results.length;
  }
}

function getRetryableServers() {
  if (state.isTesting || state.lastSettings.mode === 'ping') return [];
  const selectedByAddress = new Map(getSelectedServers().map((server) => [server.address.toLowerCase(), server]));
  const transientCodes = new Set(['TIMEOUT', 'ETIMEDOUT', 'TCP_CONNECT_TIMEOUT', 'TCP_RESPONSE_TIMEOUT', 'ECONNRESET']);
  const hasRetryableOutcome = (metric) => Boolean(metric && !metric.skipped && (
    !metric.responded
    || metric.truncated
    || Object.entries(metric.replyOutcomes || {}).some(([code, count]) => count > 0 && transientCodes.has(String(code).toUpperCase()))
  ));
  const retryAddresses = new Set(state.results
    .filter((result) => {
      if (result.error) return true;
      const dns = result.dns;
      if (!dns?.tested || dns.skipped) return false;
      return [dns, ...Object.values(dns.transportChecks || {}), dns.udpFallback, dns.tcpFallback]
        .some(hasRetryableOutcome);
    })
    .map((result) => String(result.address || '').toLowerCase())
    .filter((address) => selectedByAddress.has(address)));
  return [...retryAddresses].map((address) => selectedByAddress.get(address));
}

function updateRetryFailedButton() {
  const retryableCount = getRetryableServers().length;
  elements.retryFailedButton.hidden = retryableCount === 0;
  elements.retryFailedButton.disabled = state.isTesting || retryableCount === 0;
  elements.retryFailedButton.textContent = t('retryFailed', { count: retryableCount });
}

function renderResults() {
  renderStats();
  renderTable();
  renderNetworkNotice();
  const hasTestedResults = state.results.some((result) => result.dns?.tested || result.ping?.tested);
  elements.exportButton.disabled = !hasTestedResults || state.isTesting;
  updateSortControls();
  updateResultFilterControls();
  updateRetryFailedButton();
}

function renderNetworkNotice() {
  if (state.isTesting) {
    elements.networkNotice.hidden = true;
    elements.networkNotice.textContent = '';
    return;
  }
  const dnsResults = state.results.filter((result) => result.dns?.tested && !result.dns?.skipped);
  if (!dnsResults.length) {
    elements.networkNotice.hidden = true;
    elements.networkNotice.textContent = '';
    return;
  }
  const fallbackResults = dnsResults.filter((result) => result.dns?.transportMode !== 'independent');
  const tcpFallbackCount = fallbackResults.filter((result) => result.dns?.responded && result.dns?.transport === 'tcp' && isDnsResolutionSuccess(result.dns)).length;
  const bothTransportsFailed = fallbackResults.filter((result) => result.dns?.tcpFallback && (!result.dns?.responded || result.dns?.truncated)).length;
  const independentResults = dnsResults.filter((result) => result.dns?.transportMode === 'independent' && result.dns.transportChecks);
  const independentUdpFailures = independentResults.filter((result) => !result.dns.transportChecks.udp?.responded || result.dns.transportChecks.udp?.truncated).length;
  const independentTcpFailures = independentResults.filter((result) => !result.dns.transportChecks.tcp?.responded || result.dns.transportChecks.tcp?.truncated).length;
  const hasIndependentTransportIssues = independentUdpFailures > 0 || independentTcpFailures > 0;
  if (!hasIndependentTransportIssues && fallbackResults.every((result) => result.dns?.responded)
    && tcpFallbackCount === 0 && bothTransportsFailed === 0) {
    elements.networkNotice.hidden = true;
    elements.networkNotice.textContent = '';
    return;
  }

  const pingResults = state.results.filter((result) => result.ping?.tested && !result.ping?.skipped);
  const pingToolAvailable = pingResults.some((result) => result.ping.error !== 'Утилита ping не найдена');
  const pingResponded = pingResults.some((result) => result.ping?.reachable);
  const message = hasIndependentTransportIssues
    ? t('networkIndependentTransportSummary', { udp: independentUdpFailures, tcp: independentTcpFailures })
    : (tcpFallbackCount && bothTransportsFailed
      ? t('networkMixedDnsResults', { fallback: tcpFallbackCount, failed: bothTransportsFailed })
      : (tcpFallbackCount
        ? t('networkTcpFallback', { count: tcpFallbackCount })
        : (bothTransportsFailed
          ? t('networkDnsNoTransport', { count: bothTransportsFailed })
          : (pingResponded
            ? t('networkDnsOnlyBlocked')
            : (pingToolAvailable && pingResults.length
              ? t(state.externalIp ? 'networkNoDnsNoPingHttps' : 'networkNoDnsNoPing')
              : t(state.externalIp ? 'networkNoDnsReplyHttps' : 'networkNoDnsReply'))))));
  const secureDnsAction = bothTransportsFailed || (hasIndependentTransportIssues && independentUdpFailures > 0 && independentTcpFailures > 0)
    ? `<button type="button" class="network-diagnostics-link" data-open-secure-dns>${escapeHtml(t('openSecureDnsTest'))}</button>`
    : '';
  elements.networkNotice.innerHTML = `<span>${escapeHtml(message)}</span><div class="network-notice-actions"><button type="button" class="network-diagnostics-link" data-open-diagnostics>${escapeHtml(t('chartDiagnoseAction'))}</button>${secureDnsAction}</div>`;
  elements.networkNotice.hidden = false;
}
function diagnosticProbeStatus(metric, kind) {
  if (!metric?.tested) return { text: t('diagStatusUnavailable'), className: 'is-idle', detail: '', detailText: '' };
  const responded = kind === 'ping' ? metric.reachable : metric.responded;
  if (kind === 'dns' && responded && metric.truncated) {
    const rcodeDetail = Number.isInteger(metric.rcode) && metric.rcode !== 0 ? ` · ${getDnsResponseCodeDetail(metric)}` : '';
    return {
      text: t('diagStatusTruncated', { time: Number.isFinite(metric.ms) ? formatMs(metric.ms) : '—' }),
      className: 'is-warning',
      detail: t('diagHintTruncated'),
      detailText: `${t('dnsTruncatedFlag')}${rcodeDetail}`,
    };
  }
  if (!responded) {
    const text = getMetricFailureDisplay(metric, kind);
    const translated = translateBackendError(metric.error);
    const detail = translated && translated !== metric.error ? translated : (metric.error || text);
    return { text, className: 'is-failed', detail, detailText: metric.error ? (translated || metric.error) : '' };
  }
  if (kind === 'dns' && metric.rcode === 0 && (metric.answerCount === 0 || metric.resolutionSucceeded === false)) {
    const text = t('diagStatusNoRecord');
    const detailText = t('dnsNoRecordDetail');
    return { text, className: 'is-warning', detail: detailText, detailText };
  }
  if (kind === 'dns' && metric.rcode !== 0) {
    const text = `${t('diagStatusRcode', { rcode: metric.rcodeName || 'RCODE' })} (${metric.errorCode || `RCODE_${metric.rcode}`})`;
    return { text, className: 'is-warning', detail: text, detailText: getDnsResponseCodeDetail(metric) };
  }
  const text = Number.isFinite(metric.ms)
    ? t('diagStatusReply', { time: formatMs(metric.ms) })
    : t('diagStatusReplyNoTime');
  const detail = Number.isFinite(metric.minMs) && Number.isFinite(metric.maxMs)
    ? t('metricRange', { min: formatMs(metric.minMs), max: formatMs(metric.maxMs) })
    : '';
  return { text, className: 'is-success', detail, detailText: detail };
}

function getDiagnosticConclusion(data) {
  const probes = Array.isArray(data.probes) ? data.probes : [];
  const udpReplied = probes.some((probe) => probe.udp?.responded && !probe.udp?.truncated);
  const tcpReplied = probes.some((probe) => probe.tcp?.responded && !probe.tcp?.truncated);
  const udpResolved = probes.some((probe) => isDnsResolutionSuccess(probe.udp));
  const tcpResolved = probes.some((probe) => isDnsResolutionSuccess(probe.tcp));
  const udpTruncated = probes.some((probe) => probe.udp?.responded && probe.udp?.truncated);
  const pingWorks = probes.some((probe) => probe.ping?.reachable);
  const systemWorks = data.systemLookup?.responded;
  if (udpTruncated && tcpReplied) return t('diagUdpTruncatedTcpWorks');
  if (udpTruncated && !tcpReplied && !udpResolved) return t('diagUdpTruncatedTcpFails');
  if (systemWorks && !udpReplied && !tcpReplied) return t('diagSystemWorksDirectFails');
  if (!udpReplied && tcpReplied) return t('diagUdpOnly');
  if (udpReplied && !tcpReplied) return t('diagTcpOnly');
  if (udpResolved || tcpResolved) return t('diagDnsWorks');
  if (udpReplied || tcpReplied) return t('diagDnsReplyNoResolution');
  if (pingWorks) return t('diagAllDnsFailedPing');
  return t('diagNoDnsNoPing');
}

function getDiagnosticHints(data) {
  const probes = Array.isArray(data.probes) ? data.probes : [];
  const udpReplied = probes.some((probe) => probe.udp?.responded && !probe.udp?.truncated);
  const tcpReplied = probes.some((probe) => probe.tcp?.responded && !probe.tcp?.truncated);
  const udpResolved = probes.some((probe) => isDnsResolutionSuccess(probe.udp));
  const tcpResolved = probes.some((probe) => isDnsResolutionSuccess(probe.tcp));
  const udpTruncated = probes.some((probe) => probe.udp?.responded && probe.udp?.truncated);
  const pingWorks = probes.some((probe) => probe.ping?.reachable);
  const systemWorks = Boolean(data.systemLookup?.responded);
  const emptyNoError = probes.some((probe) => [probe.udp, probe.tcp].some((metric) => (
    metric?.responded && metric.rcode === 0 && metric.answerCount === 0
  )));
  const hints = [];
  if (udpTruncated) hints.push('diagHintTruncated');
  if (!udpReplied && tcpReplied && !udpTruncated) hints.push('diagHintUdpOnly');
  if (systemWorks && !udpReplied && !tcpReplied) hints.push('diagHintSystemOnly');
  if (!udpReplied && !tcpReplied && pingWorks) hints.push('diagHintPingOnly');
  if (!udpReplied && !tcpReplied && !pingWorks) hints.push('diagHintNoDns');
  if ((udpReplied || tcpReplied) && !udpResolved && !tcpResolved) hints.push('diagHintDnsReplyNoResolution');
  if ((udpResolved || tcpResolved) && !pingWorks) hints.push('diagHintPingBlocked');
  if (emptyNoError) hints.push('diagHintNoRecord');
  if (data.resolverPath?.possibleInterception) hints.push('diagHintSharedResolver');
  return [...new Set(hints)];
}
function renderDiagnosticHints(data) {
  const hints = getDiagnosticHints(data);
  elements.diagnosticHints.hidden = hints.length === 0;
  elements.diagnosticHints.innerHTML = hints.length
    ? `<strong>${escapeHtml(t('diagnosticHintsTitle'))}</strong><ul>${hints.map((hint) => `<li>${escapeHtml(t(hint))}</li>`).join('')}</ul>`
    : '';
}

function getDiagnosticRoleLabel(role) {
  if (role === 'system') return t('diagnosticSystemRole');
  if (role === 'system-and-reference') return t('diagnosticSharedRole');
  return t('diagnosticReferenceRole');
}

function renderDiagnosticTargets(data) {
  if (!Array.isArray(data.probes) || !data.probes.length) {
    elements.diagnosticTargets.innerHTML = `<p class="diagnostic-no-targets">${escapeHtml(t('diagnosticNoServers'))}</p>`;
    return;
  }
  elements.diagnosticTargets.innerHTML = data.probes.map((probe) => {
    const udp = diagnosticProbeStatus(probe.udp, 'dns');
    const tcp = diagnosticProbeStatus(probe.tcp, 'dns');
    const ping = diagnosticProbeStatus(probe.ping, 'ping');
    const metric = (label, status) => `<div class="diagnostic-probe ${status.className}" title="${escapeHtml(status.detail || status.text)}"><span>${escapeHtml(label)}</span><strong>${escapeHtml(status.text)}</strong>${status.detailText ? `<small>${escapeHtml(status.detailText)}</small>` : ''}</div>`;
    const targetLabel = probe.local || !probe.address ? t('localResolverHidden') : probe.address;
    return `<article class="diagnostic-target-card">
      <div class="diagnostic-target-heading"><strong><code>${escapeHtml(targetLabel)}</code></strong><small>${escapeHtml(getDiagnosticRoleLabel(probe.role))}</small></div>
      <div class="diagnostic-probe-grid">${metric(t('diagnosticUdp'), udp)}${metric(t('diagnosticTcp'), tcp)}${metric(t('diagnosticIcmp'), ping)}</div>
    </article>`;
  }).join('');
}

function renderDiagnostics(data = state.diagnostics) {
  elements.exportReportButton.disabled = !data || state.diagnosticsRunning;
  if (!data) {
    const failed = Boolean(state.diagnosticsError) && !state.diagnosticsRunning;
    const errorText = failed ? (translateBackendError(state.diagnosticsError) || t('diagnosticsError')) : '';
    elements.diagnosticSystemStatus.textContent = failed ? t('diagnosticFailed') : (state.diagnosticsRunning ? t('diagnosticsLoading') : t('diagnosticWaiting'));
    elements.diagnosticSystemStatus.className = `diagnostic-status ${failed ? 'is-failed' : 'is-idle'}`;
    elements.diagnosticSystemDetails.textContent = failed ? errorText : '—';
    elements.diagnosticConfiguredDns.textContent = '—';
    elements.diagnosticUpstreamDns.textContent = '—';
    elements.diagnosticConclusion.textContent = failed ? errorText : (state.diagnosticsRunning ? t('diagnosticsLoading') : t('diagnosticInitial'));
    if (failed) elements.diagnosticsLastUpdated.textContent = t('diagnosticsError');
    elements.diagnosticHints.hidden = true;
    elements.diagnosticHints.innerHTML = '';
    elements.diagnosticTargets.innerHTML = '';
    return;
  }

  const lookup = data.systemLookup || {};
  const lookupSucceeded = Boolean(lookup.responded);
  const lookupStatus = lookupSucceeded
    ? (Number.isFinite(lookup.ms) ? t('diagStatusReply', { time: formatMs(lookup.ms) }) : t('diagStatusReplyNoTime'))
    : getMetricFailureLabel(lookup, 'dns');
  elements.diagnosticSystemStatus.textContent = lookupStatus;
  elements.diagnosticSystemStatus.className = `diagnostic-status ${lookupSucceeded ? 'is-success' : 'is-failed'}`;
  elements.diagnosticSystemDetails.textContent = lookupSucceeded
    ? t('diagSystemSuccess', { domain: data.settings?.domain || '', addresses: (lookup.addresses || []).join(', ') })
    : t('diagSystemFailed', { domain: data.settings?.domain || '', error: lookupStatus });

  const systemDnsServers = Array.isArray(data.systemDnsServers) ? data.systemDnsServers : [];
  elements.diagnosticConfiguredDns.textContent = systemDnsServers.length
    ? systemDnsServers.map((server) => {
      const address = typeof server === 'string' ? server : server?.address;
      if (server?.local || !address || isLoopbackAddress(address)) return t('localResolverHidden');
      return `${address}${isPrivateNetworkAddress(address) ? ` · ${t('localDnsRelay')}` : ''}`;
    }).join(', ')
    : t('diagnosticNoServers');
  const upstream = data.upstreamResolver?.addresses;
  elements.diagnosticUpstreamDns.textContent = Array.isArray(upstream) && upstream.length
    ? `${upstream.join(', ')}${Number.isFinite(data.upstreamResolver.ms) ? ` · ${formatMs(data.upstreamResolver.ms)} ${t('milliseconds')}` : ''}`
    : t('diagnosticNoUpstream');

  elements.diagnosticConclusion.textContent = getDiagnosticConclusion(data);
  renderDiagnosticHints(data);
  elements.diagnosticsLastUpdated.textContent = t('diagnosticsUpdated', { time: formatDate(data.checkedAt) });
  renderDiagnosticTargets(data);
}

async function runDiagnostics() {
  if (state.diagnosticsRunning) return;
  const settings = readSettings();
  const diagnosticSettings = {
    domain: settings.domain || DEFAULT_SETTINGS.domain,
    recordType: settings.recordType,
    timeoutMs: settings.timeoutMs,
  };
  state.diagnosticsRunning = true;
  state.diagnostics = null;
  state.diagnosticsError = null;
  elements.diagnosticsLastUpdated.textContent = t('diagnosticsLoading');
  renderDiagnostics(null);
  elements.diagnosticsButton.disabled = true;
  try {
    const { response, data } = await requestJson('/api/diagnostics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(diagnosticSettings),
    }, 15000);
    if (!response.ok) throw new Error(data.error || t('diagnosticsError'));
    state.diagnostics = data;
    renderDiagnostics(data);
    window.dispatchEvent(new Event('dnspulse:diagnostics-complete'));
  } catch (error) {
    state.diagnosticsError = error.message || t('diagnosticsError');
    const errorText = translateBackendError(state.diagnosticsError) || t('diagnosticsError');
    elements.diagnosticsLastUpdated.textContent = t('diagnosticsError');
    elements.diagnosticSystemStatus.textContent = t('diagnosticFailed');
    elements.diagnosticSystemStatus.className = 'diagnostic-status is-failed';
    elements.diagnosticSystemDetails.textContent = errorText;
    elements.diagnosticConclusion.textContent = errorText;
    elements.diagnosticHints.hidden = true;
    elements.diagnosticHints.innerHTML = '';
    elements.diagnosticTargets.innerHTML = '';
    showToast(errorText, true);
  } finally {
    state.diagnosticsRunning = false;
    elements.diagnosticsButton.disabled = false;
    if (state.diagnostics) renderDiagnostics(state.diagnostics);
    else elements.exportReportButton.disabled = true;
  }
}

function showDiagnosticsPanel() {
  elements.diagnosticsPanel.hidden = false;
  elements.diagnosticsButton.setAttribute('aria-expanded', 'true');
  return runDiagnostics();
}

function summarizeReportMetric(metric, kind, includeAnswers = false) {
  if (!metric?.tested) return { tested: false };
  const summary = {
    tested: true,
    responded: kind === 'dns' ? Boolean(metric.responded) : Boolean(metric.reachable),
    ms: Number.isFinite(metric.ms) ? metric.ms : null,
    minMs: Number.isFinite(metric.minMs) ? metric.minMs : null,
    maxMs: Number.isFinite(metric.maxMs) ? metric.maxMs : null,
    jitterMs: Number.isFinite(metric.jitterMs) ? metric.jitterMs : null,
    samplesMs: Array.isArray(metric.samplesMs) ? metric.samplesMs : [],
    replies: Number.isInteger(metric.replies) ? metric.replies : null,
    attempts: Number.isInteger(metric.attempts) ? metric.attempts : null,
    p95Ms: Number.isFinite(metric.p95Ms) ? metric.p95Ms : null,
    retryCount: Number.isFinite(metric.retryCount) ? metric.retryCount : 0,
    networkQueries: Number.isFinite(metric.networkQueries) ? metric.networkQueries : null,
    effectiveTimeoutMs: Number.isFinite(metric.effectiveTimeoutMs) ? metric.effectiveTimeoutMs : null,
    skipped: Boolean(metric.skipped),
    errorCode: metric.errorCode || null,
  };
  if (kind === 'dns') {
    Object.assign(summary, {
      transport: metric.transport || null,
      transportMode: metric.transportMode || null,
      resolutionSucceeded: isDnsResolutionSuccess(metric),
      mixedResults: Boolean(metric.mixedResults),
      transportInconsistent: Boolean(metric.transportInconsistent),
      replyOutcomes: metric.replyOutcomes || null,
      truncated: Boolean(metric.truncated),
      rcode: Number.isInteger(metric.rcode) ? metric.rcode : null,
      rcodeName: metric.rcodeName || null,
      answerCount: Number.isInteger(metric.answerCount) ? metric.answerCount : null,
      authenticatedData: Boolean(metric.authenticatedData),
      udpFallbackUsed: Boolean(metric.udpFallback),
    });
    if (metric.transportChecks) {
      summary.transportChecks = {
        udp: summarizeReportMetric(metric.transportChecks.udp, 'dns', includeAnswers),
        tcp: summarizeReportMetric(metric.transportChecks.tcp, 'dns', includeAnswers),
      };
    }
    for (const transport of ['udpFallback', 'tcpFallback']) {
      if (metric[transport]) {
        summary[transport] = {
          ...summarizeReportMetric({ ...metric[transport], tested: true }, 'dns', includeAnswers),
          reason: metric[transport].reason || null,
        };
      }
    }
    if (metric.warmup?.attempted) {
      summary.warmup = {
        responded: Boolean(metric.warmup.responded),
        ms: Number.isFinite(metric.warmup.ms) ? metric.warmup.ms : null,
        rcode: Number.isInteger(metric.warmup.rcode) ? metric.warmup.rcode : null,
        rcodeName: metric.warmup.rcodeName || null,
        errorCode: metric.warmup.errorCode || null,
      };
    }
    if (metric.cacheComparison) {
      const summarizeCache = (probe) => {
        if (!probe) return null;
        const summary = {
          responded: Boolean(probe.responded),
          resolutionSucceeded: isDnsResolutionSuccess(probe),
          mixedResults: Boolean(probe.mixedResults),
          transportInconsistent: Boolean(probe.transportInconsistent),
          replyOutcomes: probe.replyOutcomes || null,
          ms: Number.isFinite(probe.ms) ? probe.ms : null,
          p95Ms: Number.isFinite(probe.p95Ms) ? probe.p95Ms : null,
          samplesMs: Array.isArray(probe.samplesMs) ? probe.samplesMs : [],
          retryCount: Number.isFinite(probe.retryCount) ? probe.retryCount : 0,
          rcode: Number.isInteger(probe.rcode) ? probe.rcode : null,
          rcodeName: probe.rcodeName || null,
          answerCount: Number.isInteger(probe.answerCount) ? probe.answerCount : null,
          truncated: Boolean(probe.truncated),
          transport: probe.transport || null,
          transportMode: probe.transportMode || null,
          errorCode: probe.errorCode || null,
        };
        if (probe.transportChecks) {
          summary.transportChecks = {
            udp: summarizeReportMetric(probe.transportChecks.udp, 'dns', includeAnswers),
            tcp: summarizeReportMetric(probe.transportChecks.tcp, 'dns', includeAnswers),
          };
        }
        return summary;
      };
      summary.cacheComparison = {
        cacheHit: summarizeCache(metric.cacheComparison.cacheHit),
        cacheMiss: summarizeCache(metric.cacheComparison.cacheMiss),
        errorCode: metric.cacheComparison.errorCode || null,
        ...(includeAnswers && metric.cacheComparison.domain ? { domain: metric.cacheComparison.domain } : {}),
      };
    }
    if (includeAnswers) summary.answers = Array.isArray(metric.answers) ? metric.answers : [];
  } else {
    summary.lossPercent = Number.isFinite(metric.lossPercent) ? metric.lossPercent : null;
  }
  return summary;
}

function buildDiagnosticReport() {
  if (!state.diagnostics) return null;
  const includePublicInfo = elements.includePublicIpInReport.checked;
  const includeResolverAddresses = elements.includeReportResolverAddresses.checked;
  const includeSystemDns = elements.includeReportSystemDns.checked;
  const includeQueryDomain = elements.includeReportQueryDomain.checked;
  const currentSettings = readApiSettings();
  const lastSettings = state.lastSettings ? readApiSettings(state.lastSettings) : null;
  const diagnosticSettings = state.diagnostics.settings ? { ...state.diagnostics.settings } : null;
  if (!includeQueryDomain) {
    delete currentSettings.domain;
    if (lastSettings) delete lastSettings.domain;
    if (diagnosticSettings) delete diagnosticSettings.domain;
  }

  const results = state.results.map((result, index) => ({
    resolver: includeResolverAddresses ? (result.name || `Resolver ${index + 1}`) : `Resolver ${index + 1}`,
    ...(includeResolverAddresses ? { address: result.address || null, resolvedIp: result.ip || null } : {}),
    routeAvailable: typeof result.routeAvailable === 'boolean' ? result.routeAvailable : null,
    addressFamily: Number.isInteger(result.family) ? result.family : null,
    ping: summarizeReportMetric(result.ping, 'ping'),
    dns: summarizeReportMetric(result.dns, 'dns', includeQueryDomain),
  }));
  const diagnosticProbes = (state.diagnostics.probes || []).map((probe, index) => ({
    target: includeResolverAddresses ? (probe.address || (probe.local ? 'local resolver (address hidden)' : `Target ${index + 1}`)) : `Target ${index + 1}`,
    role: probe.role || null,
    udp: summarizeReportMetric(probe.udp, 'dns'),
    tcp: summarizeReportMetric(probe.tcp, 'dns'),
    ping: summarizeReportMetric(probe.ping, 'ping'),
  }));
  const systemDnsServers = state.networkProfile?.systemDnsServers || state.diagnostics.systemDnsServers || [];
  const upstreamResolver = state.networkProfile?.upstreamResolver || state.diagnostics.upstreamResolver || null;
  const systemLookup = state.diagnostics.systemLookup || {};
  const supplemental = typeof window.DNSPulse?.getSupplementalReportData === 'function'
    ? window.DNSPulse.getSupplementalReportData()
    : null;

  const report = {
    reportType: 'DNS Pulse support report',
    generatedAt: new Date().toISOString(),
    appVersion: state.appVersion || null,
    language: state.language,
    settings: {
      current: currentSettings,
      lastTest: lastSettings,
      selectedServerCount: getSelectedServers().length,
      ...(includeResolverAddresses ? { selectedServers: getSelectedServers().map(({ name, address }) => ({ name, address })) } : {}),
      diagnostics: diagnosticSettings,
    },
    lastTest: {
      checkedAt: state.lastCheckedAt,
      duration: state.lastTestDuration || null,
      totals: {
        serverCount: state.results.length,
        dnsResponded: state.results.filter((result) => result.dns?.responded).length,
        dnsResolved: state.results.filter((result) => isDnsResolutionSuccess(result.dns)).length,
        dnsSkippedNoRoute: state.results.filter((result) => result.dns?.skipped && result.dns?.errorCode === 'NO_ROUTE_FOR_FAMILY').length,
        pingReachable: state.results.filter((result) => result.ping?.reachable).length,
      },
      results,
    },
    diagnostics: {
      checkedAt: state.diagnostics.checkedAt || null,
      resolverPath: state.diagnostics.resolverPath ? {
        tested: Boolean(state.diagnostics.resolverPath.tested),
        status: state.diagnostics.resolverPath.status || 'unavailable',
        possibleInterception: Boolean(state.diagnostics.resolverPath.possibleInterception),
      } : null,
      systemLookup: {
        tested: Boolean(systemLookup.tested),
        responded: Boolean(systemLookup.responded),
        ms: Number.isFinite(systemLookup.ms) ? systemLookup.ms : null,
        errorCode: systemLookup.errorCode || null,
        addressCount: Array.isArray(systemLookup.addresses) ? systemLookup.addresses.length : 0,
        ...(includeSystemDns && includeQueryDomain ? { addresses: systemLookup.addresses || [] } : {}),
      },
      probes: diagnosticProbes,
    },
    privacy: {
      publicIpAndProviderIncluded: includePublicInfo,
      selectedResolverAddressesIncluded: includeResolverAddresses,
      systemDnsAndUpstreamIncluded: includeSystemDns,
      queriedDomainIncluded: includeQueryDomain,
      localInterfaceAddressesIncluded: false,
    },
    ...(supplemental ? { supplemental } : {}),
  };
  if (includeSystemDns) {
    report.network = { systemDnsServers, upstreamResolver };
  } else {
    report.network = { systemDnsServerCount: systemDnsServers.length, upstreamResolverIncluded: false };
  }
  if (includePublicInfo) {
    report.publicNetwork = { ip: state.externalIp || null, provider: state.internetProvider || null };
  }
  return report;
}

function renderSupportReportPreview() {
  const report = buildDiagnosticReport();
  elements.supportReportPreview.textContent = report
    ? JSON.stringify(report, null, 2)
    : t('reportNoData');
}

function showSupportReportPreview() {
  if (!state.diagnostics) return;
  renderSupportReportPreview();
  if (typeof elements.supportReportDialog.showModal === 'function') {
    if (!elements.supportReportDialog.open) elements.supportReportDialog.showModal();
  } else {
    elements.supportReportDialog.setAttribute('open', '');
  }
}

function downloadDiagnosticReport() {
  showSupportReportPreview();
}

function downloadSupportReport() {
  const report = buildDiagnosticReport();
  if (!report) return;
  const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `dns-pulse-support-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

async function copyTextToClipboard(value) {
  const text = String(value ?? '');
  if (!text) throw new Error('Nothing to copy.');
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
  } catch {
    // Try the selection-based fallback if the Clipboard API is blocked.
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.append(textarea);
  textarea.select();
  let copied = false;
  try {
    copied = Boolean(document.execCommand?.('copy'));
  } finally {
    textarea.remove();
  }
  if (!copied) throw new Error('Clipboard unavailable.');
}

async function copyDnsEndpoint(endpoint) {
  try {
    await copyTextToClipboard(endpoint);
    showToast(t('dnsEndpointCopied'));
  } catch {
    showToast(t('dnsEndpointCopyFailed'), true);
  }
}

async function copyDnsAddress(address) {
  try {
    await copyTextToClipboard(address);
    showToast(t('dnsAddressCopied'));
  } catch {
    showToast(t('dnsAddressCopyFailed'), true);
  }
}

async function copyBestDnsAddress() {
  const best = getBestDnsResult();
  if (!best) return;
  await copyDnsAddress(best.ip || best.address);
}

async function copySupportReport() {
  const report = buildDiagnosticReport();
  if (!report) return;
  try {
    await copyTextToClipboard(JSON.stringify(report, null, 2));
    showToast(t('reportCopied'));
  } catch {
    elements.supportReportPreview.focus();
    showToast(t('reportCopyError'), true);
  }
}

function setScanState(kind, text, duration = '') {
  elements.scanIndicator.className = `scan-indicator${kind === 'running' ? ' is-running' : kind === 'done' ? ' is-done' : kind === 'partial' ? ' is-partial' : kind === 'error' ? ' is-error' : ''}`;
  elements.scanStatus.textContent = text;
  elements.scanDuration.textContent = duration;
}

function mergeTestResultSnapshots(servers, previousResults, updatedResults) {
  const previousByAddress = new Map(previousResults.map((result) => [result.address.toLowerCase(), result]));
  const updatedByAddress = new Map(updatedResults.map((result) => [result.address.toLowerCase(), result]));
  const pendingResult = (server) => ({
    name: server.name,
    address: server.address,
    ip: null,
    family: null,
    error: null,
    ping: { tested: false, reachable: false, ms: null, minMs: null, maxMs: null, replies: 0, attempts: 1, display: null, error: null },
    dns: { tested: false, responded: false, ms: null, minMs: null, maxMs: null, samplesMs: [], jitterMs: null, replies: 0, attempts: 1, transport: null, rcode: null, rcodeName: null, error: null },
  });

  return servers.map((server) => {
    const key = server.address.toLowerCase();
    const previous = previousByAddress.get(key);
    const updated = updatedByAddress.get(key);
    if (!updated) return previous || pendingResult(server);
    if (!previous) return { ...pendingResult(server), ...updated };
    return {
      ...previous,
      ...updated,
      name: updated.name || previous.name || server.name,
      address: updated.address || previous.address || server.address,
      ip: updated.ip || previous.ip || null,
      family: updated.family ?? previous.family ?? null,
      ping: updated.ping?.tested ? updated.ping : (previous.ping || updated.ping),
      dns: updated.dns?.tested ? updated.dns : (previous.dns || updated.dns),
    };
  });
}

function mergeRetryResultSnapshots(servers, previousResults, updatedResults) {
  const retriedResults = mergeTestResultSnapshots(servers, previousResults, updatedResults);
  const retriedByAddress = new Map(retriedResults.map((result) => [result.address.toLowerCase(), result]));
  const previousAddresses = new Set(previousResults.map((result) => result.address.toLowerCase()));
  const merged = previousResults.map((result) => retriedByAddress.get(result.address.toLowerCase()) || result);
  for (const result of retriedResults) {
    if (!previousAddresses.has(result.address.toLowerCase())) merged.push(result);
  }
  return merged;
}

async function readStreamedTestResponse(response, total, onResults) {
  const results = new Array(total);
  let completion = null;
  const handleLine = (line) => {
    if (!line.trim()) return;
    const event = JSON.parse(line);
    if (event.type === 'error') throw new Error(event.error || t('apiTestFailed'));
    if (event.type === 'result') {
      if (!Number.isInteger(event.index) || event.index < 0 || event.index >= total || !event.result) {
        throw new Error(t('testStreamIncomplete'));
      }
      results[event.index] = event.result;
      onResults(results.filter(Boolean));
    } else if (event.type === 'done') {
      completion = event;
    }
  };

  if (typeof response.body?.getReader === 'function') {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let pending = '';
    while (true) {
      const chunk = await reader.read();
      pending += decoder.decode(chunk.value || new Uint8Array(), { stream: !chunk.done });
      let newline = pending.indexOf('\n');
      while (newline !== -1) {
        handleLine(pending.slice(0, newline));
        pending = pending.slice(newline + 1);
        newline = pending.indexOf('\n');
      }
      if (chunk.done) break;
    }
    if (pending.trim()) handleLine(pending);
  } else {
    const body = await response.text();
    body.split(/\r?\n/).forEach(handleLine);
  }

  const received = results.filter(Boolean);
  if (!completion || received.length !== total) throw new Error(t('testStreamIncomplete'));
  return { ...completion, results: received };
}

function getDnsTestRequestTimeoutMs(serverCount, settings) {
  const count = Math.max(1, Math.floor(Number(serverCount) || 1));
  const maximumMs = 6 * 60 * 60 * 1000;
  const maxAdaptiveTimeoutMs = 5000;
  const maxTransientRetries = 2;
  const resolveTimeoutMs = 3000;
  const dnsTimeoutMs = settings.mode === 'ping'
    ? 0
    : ((((settings.attempts || 1) + maxTransientRetries + (settings.warmup ? 1 : 0)) * maxAdaptiveTimeoutMs + 700)
      * 2
      * (settings.cacheProbe ? 2 : 1));
  const pingTimeoutMs = settings.mode === 'dns'
    ? 0
    : (settings.timeoutMs * settings.attempts) + 1000;
  const perServerTimeoutMs = resolveTimeoutMs + Math.max(dnsTimeoutMs, pingTimeoutMs) + 750;
  return Math.min(maximumMs, Math.max(10_000, count * perServerTimeoutMs + 30_000));
}

function cancelCurrentTest() {
  if (!state.isTesting || !state.currentTestController) return;
  state.testCancelRequested = true;
  elements.cancelTestButton.disabled = true;
  state.currentTestController.abort();
}

function createTestCancellationWatch(controller) {
  let rejectCancellation;
  const promise = new Promise((_, reject) => { rejectCancellation = reject; });
  const onAbort = () => {
    if (state.testCancelRequested) rejectCancellation(new Error('testCancelled'));
  };
  controller.signal.addEventListener('abort', onAbort, { once: true });
  return {
    promise,
    cleanup: () => controller.signal.removeEventListener('abort', onAbort),
  };
}

function retryFailedServers() {
  const servers = getRetryableServers();
  if (!servers.length) return;
  runTest({ servers, retryOnly: true });
}

async function runTest({ automatic = false, servers: requestedServers, retryOnly = false } = {}) {
  if (state.isTesting) return;
  const servers = Array.isArray(requestedServers) ? requestedServers : getSelectedServers();
  const settings = retryOnly && state.lastSettings ? { ...state.lastSettings } : readSettings();
  if (!servers.length) {
    showToast(t('selectServersToast'), true);
    return;
  }
  if (servers.length > 96) {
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

  if (settings.mode === 'ping') state.resultFilter = 'all';
  const previousResults = state.results;
  const previousByAddress = new Map(previousResults.map((result) => [result.address.toLowerCase(), result]));
  const hadPreviousMeasurements = servers.some((server) => {
    const previous = previousByAddress.get(server.address.toLowerCase());
    return previous?.dns?.tested || previous?.ping?.tested;
  });
  state.results = retryOnly ? [...previousResults] : mergeTestResultSnapshots(servers, previousResults, []);
  state.isTesting = true;
  state.currentTestMode = settings.mode;
  state.currentTestAutomatic = automatic;
  state.currentTestProgress = { done: 0, total: servers.length };
  elements.networkNotice.hidden = true;
  elements.runTestButton.disabled = true;
  elements.runTestLabel.textContent = t('buttonChecking');
  const modeLabel = getModeLabel(settings.mode);
  const repeatLabel = settings.attempts > 1
    ? ` · ${settings.attempts} ${pluralize(settings.attempts, 'измерение', 'измерения', 'измерений', 'measurement', 'measurements')}`
    : '';
  const serverCount = `${servers.length} ${pluralize(servers.length, 'сервер', 'сервера', 'серверов', 'server', 'servers')}`;
  const testSignature = getTestSignature(retryOnly ? getSelectedServers() : servers, settings);
  const testTimeoutMs = getDnsTestRequestTimeoutMs(servers.length, settings);
  const controller = new AbortController();
  state.currentTestController = controller;
  state.testCancelRequested = false;
  elements.cancelTestButton.hidden = false;
  elements.cancelTestButton.disabled = false;
  let requestTimer;
  let progressTimer;
  let cancellationWatch;
  let completed = false;
  let failureMessage = '';
  const startedAt = Date.now();
  let rejectRequestTimeout;
  const armRequestTimeout = (timeoutMs) => {
    clearTimeout(requestTimer);
    const boundedTimeoutMs = Math.min(6 * 60 * 60 * 1000, Math.max(10_000, Number(timeoutMs) || testTimeoutMs));
    requestTimer = setTimeout(() => {
      controller.abort();
      rejectRequestTimeout?.(new Error(t('testTimedOut')));
    }, boundedTimeoutMs);
  };
  const runningStatus = () => automatic
    ? t('scanAutoRunning')
    : t('scanRunning', { recordType: settings.recordType, domain: settings.domain, mode: getModeLabel(settings.mode) });
  const testingDescription = t('scanTestingServers', { count: serverCount, mode: modeLabel, repeat: repeatLabel });
  const renderRunningProgress = () => {
    if (!state.isTesting) return;
    const seconds = Math.floor((Date.now() - startedAt) / 1000);
    const done = state.currentTestProgress?.done || 0;
    setScanState('running', runningStatus(), t('scanProgressElapsed', {
      done,
      total: servers.length,
      seconds,
    }));
    if (!hadPreviousMeasurements) {
      elements.tableDescription.textContent = done === 0 && seconds >= 3
        ? t('scanWaiting', { seconds })
        : testingDescription;
    }
  };
  elements.tableDescription.textContent = testingDescription;
  renderResults();
  renderRunningProgress();
  progressTimer = setInterval(renderRunningProgress, 1000);

  try {
    const timeoutPromise = new Promise((_, reject) => { rejectRequestTimeout = reject; });
    armRequestTimeout(testTimeoutMs);
    cancellationWatch = createTestCancellationWatch(controller);
    const requestPromise = (async () => {
      const response = await fetch('/api/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ servers, settings: readApiSettings(settings), stream: true }),
        signal: controller.signal,
      });
      if (!response.ok) {
        let errorData = {};
        try { errorData = await response.json(); } catch { /* The server may return a plain-text failure. */ }
        throw new Error(errorData.error || t('apiTestFailed'));
      }
      const serverTimeoutMs = Number(response.headers?.get('x-dns-pulse-test-timeout-ms'));
      if (Number.isFinite(serverTimeoutMs) && serverTimeoutMs > 0) {
        armRequestTimeout(Math.max(testTimeoutMs, serverTimeoutMs + 15_000));
      }
      return readStreamedTestResponse(response, servers.length, (partialResults) => {
        if (controller.signal.aborted || !state.isTesting) return;
        state.results = retryOnly
          ? mergeRetryResultSnapshots(servers, state.results, partialResults)
          : mergeTestResultSnapshots(servers, state.results, partialResults);
        state.currentTestProgress = { done: partialResults.length, total: servers.length };
        renderResults();
        renderRunningProgress();
      });
    })();
    const data = await Promise.race([requestPromise, timeoutPromise, cancellationWatch.promise]);
    if (state.testCancelRequested) throw new Error('testCancelled');
    state.results = retryOnly
      ? mergeRetryResultSnapshots(servers, state.results, data.results || [])
      : mergeTestResultSnapshots(servers, state.results, data.results || []);
    state.lastSettings = { ...settings, ...(data.settings || {}) };
    if (!retryOnly) state.lastTestSignature = testSignature;
    state.lastCheckedAt = data.checkedAt || new Date().toISOString();
    completed = true;
    if (!retryOnly) {
      window.dispatchEvent(new CustomEvent('dnspulse:test-complete', {
        detail: {
          checkedAt: state.lastCheckedAt,
          durationMs: data.durationMs,
          settings: readApiSettings(state.lastSettings),
          results: state.results,
        },
      }));
    }
    if (elements.supportReportDialog.open) renderSupportReportPreview();
    renderResults();
    state.lastTestStatus = getCompletionStatus();
    state.lastTestDuration = Number.isFinite(data.durationMs)
      ? `${(data.durationMs / 1000).toFixed(1)} ${t('secondsShort')}`
      : '';
    setScanState('done', state.lastTestStatus, state.lastTestDuration);
    updateLastUpdated();
    elements.tableDescription.textContent = getResultsDescription();
  } catch (error) {
    const cancelled = state.testCancelRequested;
    const timedOut = controller.signal.aborted && !cancelled;
    failureMessage = cancelled
      ? t('testCancelled')
      : (timedOut ? t('testTimedOut') : (translateBackendError(error?.message) || t('apiTestFailed')));
    if (!controller.signal.aborted) controller.abort();
    const partialResultCount = state.currentTestProgress?.done || 0;
    const scanStatusKind = cancelled ? 'idle' : (partialResultCount > 0 ? 'partial' : 'error');
    const scanStatusText = cancelled
      ? failureMessage
      : (partialResultCount > 0 ? t('scanPartialStatus', { done: partialResultCount, total: servers.length }) : t('scanError'));
    setScanState(scanStatusKind, scanStatusText, t('scanProgressElapsed', {
      done: partialResultCount,
      total: servers.length,
      seconds: Math.floor((Date.now() - startedAt) / 1000),
    }));
    if (!cancelled && /домен|domain/i.test(error?.message || '')) {
      elements.queryDomain.setAttribute('aria-invalid', 'true');
      elements.queryDomain.focus();
    }
    if (!cancelled) showToast(failureMessage, true);
  } finally {
    clearTimeout(requestTimer);
    clearInterval(progressTimer);
    cancellationWatch?.cleanup();
    const resultsReceived = state.currentTestProgress?.done || 0;
    state.isTesting = false;
    state.currentTestAutomatic = false;
    state.currentTestMode = null;
    state.currentTestProgress = null;
    state.currentTestController = null;
    state.testCancelRequested = false;
    elements.cancelTestButton.hidden = true;
    elements.cancelTestButton.disabled = false;
    updateSelectedCount();
    if (completed) {
      renderResults();
      markSettingsChanged();
    } else if (state.results.length) {
      renderResults();
      elements.tableDescription.textContent = resultsReceived > 0
        ? t('scanPartialResults', { done: resultsReceived, total: servers.length })
        : (hadPreviousMeasurements ? t('scanKeptPreviousResults') : (failureMessage || t('apiTestFailed')));
      const failureRow = document.createElement('tr');
      failureRow.className = 'empty-row';
      failureRow.innerHTML = `<td colspan="5"><span class="empty-state-icon">!</span><span>${escapeHtml(failureMessage || t('apiTestFailed'))}</span></td>`;
      elements.resultsBody.appendChild(failureRow);
    } else {
      renderStats();
      renderNetworkNotice();
      elements.exportButton.disabled = true;
      elements.tableDescription.textContent = failureMessage || t('apiTestFailed');
      elements.resultsBody.innerHTML = `<tr class="empty-row"><td colspan="5"><span class="empty-state-icon">!</span><span>${escapeHtml(failureMessage || t('apiTestFailed'))}</span></td></tr>`;
    }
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

function isLoopbackAddress(address) {
  const value = String(address || '').toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  if (value === '::1') return true;
  const parts = value.split('.').map(Number);
  return parts.length === 4 && parts[0] === 127;
}

function isPrivateNetworkAddress(address) {
  const value = String(address || '').toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  const parts = value.split('.').map(Number);
  if (parts.length === 4 && parts.every((part) => Number.isInteger(part) && part >= 0 && part <= 255)) {
    const [a, b] = parts;
    return a === 0 || a === 10 || a === 127 || a === 169 && b === 254 || a === 172 && b >= 16 && b <= 31 || a === 192 && b === 168 || a === 100 && b >= 64 && b <= 127;
  }
  if (value.startsWith('::ffff:')) return isPrivateNetworkAddress(value.slice(7));
  return value === '::' || value === '::1' || /^f[cd]/.test(value) || /^fe[89ab]/.test(value) || /^ff/.test(value);
}

function isValidIpv4Address(address) {
  if (typeof address !== 'string') return false;
  const parts = address.split('.');
  return parts.length === 4 && parts.every((part) => /^(?:0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255);
}

function isValidIpv6Address(address) {
  if (typeof address !== 'string' || address.includes('%')) return false;
  const value = address.toLowerCase();
  const compressionMatches = value.match(/::/g) || [];
  if (compressionMatches.length > 1 || value.includes(':::')) return false;
  if (value.startsWith(':') && !value.startsWith('::') || value.endsWith(':') && !value.endsWith('::')) return false;
  const groups = value.split(':');
  const lastGroup = groups.at(-1) || '';
  const hasIpv4Tail = lastGroup.includes('.');
  if (value.includes('.') && (!hasIpv4Tail || !isValidIpv4Address(lastGroup))) return false;
  const hexadecimalGroups = groups.filter(Boolean);
  if (hasIpv4Tail) hexadecimalGroups.pop();
  if (hexadecimalGroups.some((group) => !/^[0-9a-f]{1,4}$/.test(group))) return false;
  const addressUnits = hexadecimalGroups.length + (hasIpv4Tail ? 2 : 0);
  return value.includes('::') ? addressUnits < 8 : addressUnits === 8;
}

function isPublicIpv4Address(address) {
  if (!isValidIpv4Address(address) || isPrivateNetworkAddress(address)) return false;
  const [a, b, c] = address.split('.').map(Number);
  if (a === 0 || a >= 224) return false;
  if (a === 192 && (b === 0 && (c === 0 || c === 2) || b === 88 && c === 99)) return false;
  if (a === 198 && (b === 18 || b === 19 || b === 51 && c === 100)) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  return true;
}

function isPublicIpAddress(address) {
  if (typeof address !== 'string' || address.length > 45 || address !== address.trim()) return false;
  if (isValidIpv4Address(address)) return isPublicIpv4Address(address);
  if (!isValidIpv6Address(address)) return false;
  const normalized = address.toLowerCase();
  const mappedIpv4 = normalized.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (mappedIpv4) return isPublicIpv4Address(mappedIpv4[1]);
  if (isPrivateNetworkAddress(normalized)) return false;
  const firstHextet = Number.parseInt(normalized.split(':')[0] || '0', 16);
  if (firstHextet < 0x2000 || firstHextet > 0x3fff) return false;
  if (/^2001:0*db8(?::|$)/i.test(normalized)) return false;
  return true;
}

function getExternalProfileErrorMessage(error, hasPublicIp) {
  if (hasPublicIp && error?.code === 'ISP_UNAVAILABLE') return t('externalProviderUnavailableNote');
  if (error?.code === 'LOOKUP_TIMEOUT') return t('externalProfileTimeoutNote');
  if (error?.code === 'INVALID_PUBLIC_IP') return t('externalProfileInvalidNote');
  if (error?.code === 'NETWORK_ERROR') return t('externalProfileNetworkNote');
  return t(hasPublicIp ? 'externalProviderUnavailableNote' : 'externalProfileNoIpNote');
}

function getExternalProfileErrorDetails(error) {
  if (!error) return '';
  const attempts = Array.isArray(error.attempts) ? error.attempts : [];
  const details = attempts.map((attempt) => `${attempt.source}: ${attempt.errorCode}`).filter(Boolean);
  return [error.code, ...details].filter(Boolean).join(' · ');
}

function classifyExternalLookupFailures(attempts) {
  const codes = attempts.map((attempt) => String(attempt.errorCode || 'LOOKUP_FAILED'));
  if (codes.length && codes.every((code) => code === 'ETIMEDOUT')) return 'LOOKUP_TIMEOUT';
  if (codes.length && codes.every((code) => ['INVALID_PUBLIC_IP', 'INVALID_RESPONSE', 'LOOKUP_REJECTED'].includes(code))) return 'INVALID_PUBLIC_IP';
  if (codes.length && codes.every((code) => code === 'NETWORK_ERROR')) return 'NETWORK_ERROR';
  return 'LOOKUP_FAILED';
}

function formatNetworkNumber(value, digits = 1) {
  return Number(value).toLocaleString(state.language === 'en' ? 'en-US' : 'ru-RU', { maximumFractionDigits: digits });
}

function getNetworkRouteSignature(profile) {
  const routes = profile?.routes || profile?.networkInterface?.routes;
  if (!routes || typeof routes !== 'object') return '';
  const normalize = (items) => (Array.isArray(items) ? items : []).map((route) => [
    route?.family,
    route?.interfaceName,
    route?.interfaceIndex,
    route?.gateway,
    route?.metric,
    route?.interfaceMetric,
  ]);
  return JSON.stringify({ ipv4: normalize(routes.ipv4), ipv6: normalize(routes.ipv6) });
}

function trackNetworkRouteChange(profile) {
  if (!profile || profile.error) return;
  const signature = getNetworkRouteSignature(profile);
  if (signature === null) return;
  if (state.networkRouteSignature === null) state.networkRouteSignature = signature;
  else if (signature !== state.networkRouteSignature) state.networkRouteChangePending = true;
}

function formatNetworkInterfaceMetadata(networkInterface) {
  if (!networkInterface) return '';
  const signal = Number.isFinite(networkInterface.signalPercent)
    ? `${networkInterface.signalPercent}% ${t('networkWifiSignal')}`
    : (Number.isFinite(networkInterface.signalDbm) ? `${networkInterface.signalDbm} dBm` : '');
  const frequency = Number.isFinite(networkInterface.frequencyMhz) ? `${networkInterface.frequencyMhz} MHz` : '';
  const channel = Number.isFinite(networkInterface.channel) ? `${t('networkWifiChannel')} ${networkInterface.channel}` : '';
  return [
    networkInterface.name,
    networkInterface.description,
    networkInterface.radioTechnology,
    networkInterface.wifiStandard,
    signal,
    frequency,
    channel,
    networkInterface.linkSpeed,
    networkInterface.status,
  ].filter(Boolean).join(' · ');
}

function renderNetworkRoutes(profile) {
  const container = elements.networkRouteValue;
  if (!container) return;
  const routes = profile?.routes || profile?.networkInterface?.routes;
  const interfaceByName = new Map((profile?.alternateInterfaces || profile?.networkInterface?.alternateInterfaces || [])
    .concat(profile?.networkInterface ? [profile.networkInterface] : [])
    .filter((item) => item?.name)
    .map((item) => [item.name, item]));
  if (!routes || (!routes.ipv4?.length && !routes.ipv6?.length)) {
    container.innerHTML = '';
    container.hidden = true;
    return;
  }
  const lines = [
    [4, routes.ipv4 || [], t('networkRouteIpv4')],
    [6, routes.ipv6 || [], t('networkRouteIpv6')],
  ].flatMap(([family, items, label]) => items.slice(0, 4).map((route, index) => {
    const adapter = interfaceByName.get(route.interfaceName);
    const name = route.interfaceName || adapter?.name || t('networkProfileUnavailable');
    const gateway = route.gateway ? t('networkRouteVia', { gateway: route.gateway }) : t('networkRouteDirect');
    const metricValue = Number.isFinite(route.totalMetric) ? route.totalMetric : route.metric;
    const metric = Number.isFinite(metricValue) ? t('networkRouteMetric', { metric: formatNetworkNumber(metricValue, 0) }) : '';
    return `<span class="network-route-item"><strong>${escapeHtml(label)}${index ? ` ${index + 1}` : ''}</strong><span>${escapeHtml(name)} · ${escapeHtml(gateway)}${metric ? ` · ${escapeHtml(metric)}` : ''}</span></span>`;
  }));
  container.innerHTML = lines.join('');
  container.hidden = !lines.length;
}

function renderRouterProfile() {
  const profile = state.routerProfile;
  if (elements.routerWanValue) {
    if (!profile) {
      elements.routerWanValue.innerHTML = '';
      elements.routerWanValue.hidden = true;
    } else {
      const rates = [profile.maxBitRateDown, profile.maxBitRateUp].map((value) => Number.isFinite(value) ? `${formatNetworkNumber(value / 1_000_000, 0)} Mbps` : '—');
      const rows = [
        [t('routerWanType'), profile.wanAccessType || '—'],
        [t('routerWanProvider'), profile.accessProvider || '—'],
        [t('routerWanMaxRates'), `${t('speedDownload')}: ${rates[0]} · ${t('speedUpload')}: ${rates[1]}`],
      ];
      elements.routerWanValue.innerHTML = rows.map(([label, value]) => `<span><strong>${escapeHtml(label)}</strong><small>${escapeHtml(value)}</small></span>`).join('');
      elements.routerWanValue.hidden = false;
    }
  }
  if (elements.routerApiStatus) {
    elements.routerApiStatus.textContent = state.routerApiErrorCode
      ? t(`routerError${state.routerApiErrorCode}`)
      : (state.routerProfile ? t('routerApiSuccess') : t(state.routerApiLoading ? 'routerApiLoading' : 'routerApiInitial'));
    elements.routerApiStatus.classList.toggle('is-error', Boolean(state.routerApiErrorCode));
  }
  if (elements.queryRouterProfileButton) elements.queryRouterProfileButton.disabled = Boolean(state.routerApiLoading);
}

function renderNetworkProfile() {
  const injectedVersion = typeof window.DNS_PULSE_VERSION === 'string' ? window.DNS_PULSE_VERSION : '';
  state.appVersion = typeof state.appInfo?.version === 'string' ? state.appInfo.version : injectedVersion;
  renderAppVersion();
  renderExternalIp();
  const confidenceKey = state.internetProviderConfidence === 'high' ? 'providerConfidenceHigh'
    : (state.internetProviderConfidence === 'medium' ? 'providerConfidenceMedium' : 'providerConfidenceLow');
  const providerLabel = state.internetProvider
    ? t('approximateProviderLabel', {
      provider: state.internetProvider,
      asn: state.internetProviderAsn ? ` · ${state.internetProviderAsn}` : '',
      confidence: t(confidenceKey),
    })
    : null;
  elements.ispValue.textContent = providerLabel || (state.externalIpChecked ? t('networkProfileUnavailable') : t('providerDetecting'));
  const externalProfileDetails = getExternalProfileErrorDetails(state.externalProfileError);
  elements.ispValue.title = providerLabel ? t('approximateProviderLabel', { provider: state.internetProvider, asn: state.internetProviderAsn ? ` · ${state.internetProviderAsn}` : '', confidence: t(confidenceKey) }) : externalProfileDetails;
  elements.externalIpValue.title = state.externalIp ? '' : externalProfileDetails;
  elements.externalProfileNote.hidden = true;
  elements.externalProfileNote.textContent = '';
  elements.externalProfileNote.removeAttribute('title');
  if (state.externalIpChecked && (!state.externalIp || !state.internetProvider)) {
    elements.externalProfileNote.textContent = getExternalProfileErrorMessage(state.externalProfileError, Boolean(state.externalIp));
    elements.externalProfileNote.title = externalProfileDetails;
    elements.externalProfileNote.hidden = false;
  }

  const networkInterface = state.networkProfile?.networkInterface;
  const interfaceLabels = {
    ethernet: 'networkInterfaceEthernet',
    wifi: 'networkInterfaceWifi',
    cellular: 'networkInterfaceCellular',
    vpn: 'networkInterfaceVpn',
    tunnel: 'networkInterfaceTunnel',
    virtual: 'networkInterfaceVirtual',
    'virtual-switch': 'networkInterfaceVirtualSwitch',
    other: 'networkInterfaceOther',
  };
  elements.networkInterfaceValue.textContent = !state.networkProfile
    ? t('providerDetecting')
    : (networkInterface ? t(interfaceLabels[networkInterface.kind] || 'networkInterfaceOther') : t('networkInterfaceUnavailable'));
  const networkInterfaceDetails = formatNetworkInterfaceMetadata(networkInterface);
  elements.networkInterfaceDetails.textContent = networkInterfaceDetails;
  elements.networkInterfaceDetails.hidden = !networkInterfaceDetails;
  renderNetworkRoutes(state.networkProfile);
  if (elements.networkRouteChangeNote) elements.networkRouteChangeNote.hidden = !state.networkRouteChangePending;
  renderRouterProfile();

  if (!state.networkProfile) {
    elements.systemDnsValue.innerHTML = `<span class="network-profile-loading">${escapeHtml(t('providerDetecting'))}</span>`;
    elements.upstreamDnsValue.innerHTML = `<span class="network-profile-loading">${escapeHtml(t('providerDetecting'))}</span>`;
    elements.upstreamDnsValue.removeAttribute('title');
  } else if (state.networkProfile.error) {
    elements.systemDnsValue.innerHTML = `<span class="network-profile-unavailable">${escapeHtml(t('networkProfileUnavailable'))}</span>`;
    elements.upstreamDnsValue.innerHTML = `<span class="network-profile-unavailable">${escapeHtml(t('upstreamDnsUnavailable'))}</span>`;
    elements.upstreamDnsValue.removeAttribute('title');
  } else {
    const servers = Array.isArray(state.networkProfile.systemDnsServers) ? state.networkProfile.systemDnsServers : [];
    elements.systemDnsValue.innerHTML = servers.length
      ? servers.map((server) => {
        const address = typeof server === 'string' ? server : server?.address;
        const isLocal = Boolean(server?.local) || !address || isLoopbackAddress(address);
        if (isLocal) return `<span class="network-address-chip"><small>${escapeHtml(t('localResolverHidden'))}</small></span>`;
        const note = isPrivateNetworkAddress(address) ? t('localDnsRelay') : '';
        return `<span class="network-address-chip"><code>${escapeHtml(address)}</code>${note ? `<small>${escapeHtml(note)}</small>` : ''}</span>`;
      }).join('')
      : `<span class="network-profile-unavailable">${escapeHtml(t('systemDnsEmpty'))}</span>`;

    const upstream = state.networkProfile.upstreamResolver?.addresses;
    elements.upstreamDnsValue.innerHTML = Array.isArray(upstream) && upstream.length
      ? upstream.map((address) => `<span class="network-address-chip"><code>${escapeHtml(address)}</code></span>`).join('')
      : `<span class="network-profile-unavailable">${escapeHtml(t('upstreamDnsUnavailable'))}</span>`;
    const upstreamError = state.networkProfile.upstreamResolver?.error;
    if (upstreamError) {
      elements.upstreamDnsValue.title = getMetricFailureLabel({
        errorCode: state.networkProfile.upstreamResolver?.errorCode,
        error: upstreamError,
      }, 'dns');
    } else elements.upstreamDnsValue.removeAttribute('title');
  }

  elements.refreshNetworkProfileButton.disabled = state.profileLoading;
  elements.refreshNetworkProfileButton.classList.toggle('is-loading', state.profileLoading);
}

async function requestJson(url, options = {}, timeoutMs = 5000) {
  const controller = new AbortController();
  let timer;
  const request = (async () => {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const data = await response.json();
    return { response, data };
  })();
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error(t('requestTimedOut')));
    }, timeoutMs);
  });
  try {
    return await Promise.race([request, timeout]);
  } catch (error) {
    if (controller.signal.aborted) throw new Error(t('requestTimedOut'));
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function loadAppInfo() {
  try {
    const { response, data } = await requestJson('/api/info', { cache: 'no-store' });
    if (!response.ok) throw new Error(data.error || 'Application info unavailable.');
    state.appInfo = data;
  } catch {
    state.appInfo = { error: true };
  }
  renderNetworkProfile();
}

function armNetworkProfileDeadline(requestId, timeoutMs = 5000) {
  if (state.profileDeadlineTimer) clearTimeout(state.profileDeadlineTimer);
  state.profileDeadlineTimer = setTimeout(() => completeNetworkProfileLookups(requestId), timeoutMs);
}

function clearNetworkProfileDeadline(requestId) {
  if (requestId !== state.profileRequestId) return;
  clearTimeout(state.profileDeadlineTimer);
  state.profileDeadlineTimer = null;
}

function completeNetworkProfileLookups(requestId) {
  if (requestId !== state.profileRequestId) return;
  clearNetworkProfileDeadline(requestId);
  if (!state.networkProfile) state.networkProfile = { error: true };
  const locationLookupTimedOut = !state.externalIpChecked;
  if (locationLookupTimedOut) {
    state.externalIpChecked = true;
    state.externalIp = null;
    state.approximateLocation = null;
    state.internetProvider = null;
    state.internetProviderAsn = null;
    state.internetProviderConfidence = null;
    state.externalProfileError = { code: 'LOOKUP_TIMEOUT', attempts: [] };
  }
  state.profileLoading = false;
  renderNetworkProfile();
  if (locationLookupTimedOut && typeof window !== 'undefined' && typeof Event === 'function') {
    window.dispatchEvent(new Event('dnspulse:approximate-location'));
  }
}

async function loadNetworkProfile(requestId = state.profileRequestId) {
  try {
    const { response, data } = await requestJson('/api/network-profile', { cache: 'no-store' }, 4000);
    if (!response.ok) throw new Error(data.error || 'Network profile unavailable.');
    if (requestId === state.profileRequestId) {
      state.networkProfile = data;
      trackNetworkRouteChange(data);
    }
  } catch {
    if (requestId === state.profileRequestId) state.networkProfile = { error: true };
  }
  if (requestId === state.profileRequestId) renderNetworkProfile();
}

async function pollNetworkRoute() {
  if (document.visibilityState === 'hidden' || state.profileLoading) return;
  const requestId = state.profileRequestId;
  try {
    const { response, data } = await requestJson('/api/network-profile', { cache: 'no-store' }, 4000);
    if (!response.ok || requestId !== state.profileRequestId || data?.error) return;
    state.networkProfile = data;
    trackNetworkRouteChange(data);
    renderNetworkProfile();
  } catch {
    // Periodic route checks are advisory; the manual refresh remains available.
  }
}

async function confirmNetworkRouteChange() {
  if (!state.networkRouteChangePending || !window.confirm(t('networkRouteConfirmPrompt'))) return;
  const signature = getNetworkRouteSignature(state.networkProfile);
  if (signature !== null) state.networkRouteSignature = signature;
  state.networkRouteChangePending = false;
  renderNetworkProfile();
  await refreshNetworkProfile();
}

async function queryRouterWanProfile() {
  if (state.routerApiLoading) return;
  const host = elements.routerApiHost.value.trim();
  const protocol = elements.routerApiProtocol.value === 'https' ? 'https' : 'http';
  const port = Number(elements.routerApiPort.value);
  const username = elements.routerApiUsername.value.trim();
  const password = elements.routerApiPassword.value;
  state.routerApiLoading = true;
  state.routerApiErrorCode = null;
  state.routerProfile = null;
  renderRouterProfile();
  try {
    const { response, data } = await requestJson('/api/router-profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ host, protocol, port, username, password }),
    }, 12_000);
    if (!response.ok) {
      state.routerApiErrorCode = data.code || 'ROUTER_REQUEST_FAILED';
      return;
    }
    state.routerProfile = data;
  } catch {
    state.routerApiErrorCode = 'ROUTER_REQUEST_FAILED';
  } finally {
    elements.routerApiPassword.value = '';
    state.routerApiLoading = false;
    renderRouterProfile();
  }
}

async function fetchExternalJson(url, timeoutMs = 2200) {
  const { response, data } = await requestJson(url, {
    cache: 'no-store',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  }, timeoutMs);
  if (!response.ok) throw Object.assign(new Error(`External profile lookup returned HTTP ${response.status}.`), { code: `HTTP_${response.status}` });
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw Object.assign(new Error('External profile lookup returned invalid JSON.'), { code: 'INVALID_RESPONSE' });
  }
  return data;
}

function getInternetProviderLabel(profile) {
  const connection = profile?.connection && typeof profile.connection === 'object' ? profile.connection : {};
  const company = profile?.company && typeof profile.company === 'object' ? profile.company : {};
  const asn = profile?.asn && typeof profile.asn === 'object' ? profile.asn : {};
  for (const candidate of [connection.isp, profile?.isp, connection.org, profile?.org, company.name, asn.name, asn.org, profile?.as]) {
    if (typeof candidate !== 'string' || !candidate.trim()) continue;
    const cleaned = candidate.trim().replace(/^AS\s*\d+\s*/i, '').replace(/\s*\(AS\s*\d+\)$/i, '').trim();
    if (cleaned && !/^(?:unknown|n\/a|not available|none|-)$/i.test(cleaned)) return cleaned;
  }
  return null;
}

function getInternetProviderAsn(profile) {
  const candidates = [
    profile?.asn?.asn,
    profile?.asn?.number,
    profile?.connection?.asn,
    profile?.asn,
    profile?.as,
  ];
  for (const candidate of candidates) {
    if (typeof candidate !== 'string' && typeof candidate !== 'number') continue;
    const match = String(candidate).match(/(?:^|\b)AS\s*(\d{1,10})\b|^(\d{1,10})$/i);
    const number = Number(match?.[1] || match?.[2]);
    if (Number.isSafeInteger(number) && number > 0) return `AS${number}`;
  }
  return null;
}

function getProviderLookupConfidence(results) {
  const candidates = results.filter((result) => result?.address && result?.providerName);
  if (candidates.length < 2) return 'low';
  const asns = candidates.map((result) => result.asn).filter(Boolean);
  if (asns.length >= 2 && new Set(asns).size === 1) return 'high';
  const normalize = (name) => String(name || '').toLowerCase().replace(/[^a-z0-9а-яё]+/gi, ' ').replace(/\b(?:inc|llc|ltd|limited|corp|corporation|company|co)\b/gi, '').replace(/\s+/g, ' ').trim();
  const names = candidates.map((result) => normalize(result.providerName)).filter(Boolean);
  if (names.length >= 2 && new Set(names).size === 1) return 'medium';
  return 'low';
}

function parseIpGeolocation(profile) {
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) return null;
  const nested = profile.location && typeof profile.location === 'object' && !Array.isArray(profile.location)
    ? profile.location
    : {};
  const coordinatePair = typeof profile.loc === 'string' ? profile.loc.split(',') : [];
  const toCoordinate = (value, minimum, maximum) => {
    if (typeof value === 'string' && !value.trim()) return null;
    if (typeof value !== 'number' && typeof value !== 'string') return null;
    const numeric = Number(value);
    return Number.isFinite(numeric) && numeric >= minimum && numeric <= maximum ? numeric : null;
  };
  const latitude = toCoordinate(profile.latitude ?? profile.lat ?? nested.latitude ?? coordinatePair[0], -90, 90);
  const longitude = toCoordinate(profile.longitude ?? profile.lon ?? nested.longitude ?? coordinatePair[1], -180, 180);
  const cleanText = (...values) => {
    for (const value of values) {
      if (typeof value !== 'string') continue;
      const cleaned = value.trim().replace(/\s+/g, ' ').slice(0, 120);
      if (cleaned && !/^(?:unknown|n\/a|not available|none|-)$/i.test(cleaned)) return cleaned;
    }
    return null;
  };
  const rawCountry = cleanText(profile.country_name, profile.countryName, nested.country_name, nested.country, profile.country);
  const rawCountryCode = cleanText(profile.country_code, profile.countryCode, nested.country_code, nested.countryCode)
    || (/^[a-z]{2}$/i.test(rawCountry || '') ? rawCountry : null);
  const country = rawCountry && !/^[a-z]{2}$/i.test(rawCountry) ? rawCountry : null;
  const location = {
    city: cleanText(profile.city, nested.city),
    region: cleanText(profile.region, profile.region_name, nested.region, nested.region_name, nested.state),
    country,
    countryCode: rawCountryCode ? rawCountryCode.toUpperCase().slice(0, 3) : null,
    latitude,
    longitude,
  };
  return Object.values(location).some((value) => value !== null) ? location : null;
}

async function lookupExternalNetworkSource(source) {
  try {
    const profile = await fetchExternalJson(source.url, 2200);
    if (profile?.success === false || profile?.error === true) {
      return { source: source.id, kind: source.kind, errorCode: 'LOOKUP_REJECTED' };
    }
    const address = typeof profile?.ip === 'string' ? profile.ip.trim() : '';
    if (!isPublicIpAddress(address)) {
      return { source: source.id, kind: source.kind, errorCode: 'INVALID_PUBLIC_IP' };
    }
    return {
      source: source.id,
      kind: source.kind,
      address,
      providerName: source.kind === 'provider' ? getInternetProviderLabel(profile) : null,
      asn: source.kind === 'provider' ? getInternetProviderAsn(profile) : null,
      approximateLocation: source.kind === 'provider' ? parseIpGeolocation(profile) : null,
    };
  } catch (error) {
    const isTimeout = error?.name === 'AbortError' || error?.code === 'ETIMEDOUT' || error?.message === t('requestTimedOut');
    const errorCode = isTimeout ? 'ETIMEDOUT' : (error?.code || (error?.name === 'SyntaxError' ? 'INVALID_RESPONSE' : 'NETWORK_ERROR'));
    return { source: source.id, kind: source.kind, errorCode };
  }
}

async function loadExternalNetworkInfo(requestId = state.profileRequestId) {
  state.externalIpChecked = false;
  state.externalIp = null;
  state.approximateLocation = null;
  state.externalProfileError = null;
  state.internetProvider = null;
  state.internetProviderAsn = null;
  state.internetProviderConfidence = null;
  renderNetworkProfile();
  let totalTimer;
  try {
    const primaryProviderSources = [
      { id: 'ipapi.co', url: 'https://ipapi.co/json/', kind: 'provider' },
      { id: 'ipwho.is', url: 'https://ipwho.is/', kind: 'provider' },
    ];
    const secondaryProviderSources = [
      { id: 'ipinfo.io', url: 'https://ipinfo.io/json', kind: 'provider' },
      { id: 'api.ipapi.is', url: 'https://api.ipapi.is/', kind: 'provider' },
    ];
    const ipSources = [
      { id: 'api.ipify.org', url: 'https://api.ipify.org?format=json', kind: 'ip' },
      { id: 'api64.ipify.org', url: 'https://api64.ipify.org?format=json', kind: 'ip' },
    ];
    const lookup = (async () => {
      const primaryResults = await Promise.all(primaryProviderSources.map(lookupExternalNetworkSource));
      const primaryEnriched = primaryResults.find((result) => result.address && result.providerName);
      const primaryLocation = primaryEnriched?.approximateLocation
        || primaryResults.find((result) => result.address === primaryEnriched?.address && result.approximateLocation)?.approximateLocation
        || null;
      if (primaryEnriched) {
        return { candidate: primaryEnriched, providerResults: primaryResults, results: primaryResults, approximateLocation: primaryLocation };
      }

      const secondaryResults = await Promise.all(secondaryProviderSources.map(lookupExternalNetworkSource));
      const providerResults = [...primaryResults, ...secondaryResults];
      const enrichedCandidate = providerResults.find((result) => result.address && result.providerName);
      const providerCandidate = enrichedCandidate || providerResults.find((result) => result.address);
      const approximateLocation = providerCandidate?.approximateLocation
        || providerResults.find((result) => result.address === providerCandidate?.address && result.approximateLocation)?.approximateLocation
        || null;
      if (providerCandidate) return { candidate: providerCandidate, providerResults, results: providerResults, approximateLocation };

      const ipResults = await Promise.all(ipSources.map(lookupExternalNetworkSource));
      return {
        candidate: ipResults.find((result) => result.address) || null,
        providerResults,
        results: [...providerResults, ...ipResults],
        approximateLocation,
      };
    })();
    const deadline = new Promise((_, reject) => {
      totalTimer = setTimeout(() => reject(Object.assign(new Error('Public profile lookup timed out.'), { code: 'LOOKUP_TIMEOUT' })), 7000);
    });
    const { candidate, providerResults, results, approximateLocation } = await Promise.race([lookup, deadline]);
    if (!candidate) {
      const attempts = results.map(({ source, errorCode }) => ({ source, errorCode: errorCode || 'INVALID_RESPONSE' }));
      throw Object.assign(new Error('No public IP lookup source returned a valid address.'), {
        code: classifyExternalLookupFailures(attempts),
        attempts,
      });
    }
    const providerFailures = providerResults
      .filter((result) => !result.providerName)
      .map(({ source, errorCode }) => ({ source, errorCode: errorCode || 'PROVIDER_NOT_RETURNED' }));
    if (requestId === state.profileRequestId) {
      state.externalIp = candidate.address;
      state.approximateLocation = approximateLocation || candidate.approximateLocation || null;
      state.internetProvider = candidate.providerName || null;
      state.internetProviderAsn = candidate.asn || null;
      state.internetProviderConfidence = candidate.providerName ? getProviderLookupConfidence(providerResults) : null;
      state.externalProfileError = candidate.providerName
        ? null
        : { code: 'ISP_UNAVAILABLE', attempts: providerFailures };
    }
  } catch (error) {
    if (requestId === state.profileRequestId) {
      const attempts = Array.isArray(error?.attempts) ? error.attempts : [];
      const errorCode = error?.code || 'LOOKUP_FAILED';
      state.externalIp = null;
      state.approximateLocation = null;
      state.internetProvider = null;
      state.internetProviderAsn = null;
      state.internetProviderConfidence = null;
      state.externalProfileError = { code: errorCode, attempts };
    }
  } finally {
    clearTimeout(totalTimer);
    if (requestId === state.profileRequestId) {
      state.externalIpChecked = true;
      renderNetworkProfile();
      if (state.results.length) renderNetworkNotice();
      if (typeof window !== 'undefined' && typeof Event === 'function') {
        window.dispatchEvent(new Event('dnspulse:approximate-location'));
      }
    }
  }
}

async function refreshNetworkProfile() {
  state.profileLoading = true;
  renderNetworkProfile();
  state.networkProfile = null;
  state.externalIpChecked = false;
  state.externalIp = null;
  state.approximateLocation = null;
  state.externalProfileError = null;
  state.internetProvider = null;
  state.internetProviderAsn = null;
  state.internetProviderConfidence = null;
  renderNetworkProfile();
  const requestId = ++state.profileRequestId;
  armNetworkProfileDeadline(requestId, 7500);
  try {
    await Promise.allSettled([loadNetworkProfile(requestId), loadExternalNetworkInfo(requestId)]);
  } finally {
    if (requestId === state.profileRequestId) {
      completeNetworkProfileLookups(requestId);
    }
  }
}

async function resolveCustomServers(items) {
  const candidates = items.filter((item) => item && item.address);
  if (!candidates.length) return;
  try {
    const { response, data } = await requestJson('/api/resolve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ servers: candidates.map((item) => ({ name: item.name, address: item.address })) }),
    }, 15000);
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
  let remaining = Math.max(0, 96 - currentCount);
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
  if (added.length) saveServerSelection();
  renderCustomTags();
  updateSelectedCount();
  markSettingsChanged();
  window.dispatchEvent(new Event('dnspulse:servers-change'));
  if (added.length) resolveCustomServers(added);
  if (limitReached) showToast(t('serverLimitToast'), true);
  else if (invalid.length) showToast(t('tooLongAddress', { address: invalid[0] }), true);
  else if (!added.length) showToast(t('duplicateServers'), false);
  else {
    const addedCount = `${added.length} ${pluralize(added.length, 'адрес', 'адреса', 'адресов', 'address', 'addresses')}`;
    showToast(t('customAddedToast', { count: addedCount }));
  }
}

function escapeCsvCell(value) {
  let text = String(value ?? '');
  if (typeof value === 'string' && /^[\u0000-\u0020\u00a0]*[=+\-@]/.test(value)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function getDnsCsvOutcome(metric) {
  if (!metric) return '';
  if (metric.skipped) return t('statusFamilySkipped');
  if (!metric.responded) return getMetricFailureDisplay(metric, 'dns');
  if (metric.truncated) return t('statusDnsTruncated');
  if (metric.transportInconsistent) return t('statusDnsTransportMismatch');
  if (metric.mixedResults) return t('statusDnsMixed');
  if (Number.isInteger(metric.rcode) && metric.rcode !== 0) {
    return metric.rcode === 3
      ? t('statusDnsNxDomain')
      : t('statusDnsError', { error: metric.rcodeName || `RCODE_${metric.rcode}` });
  }
  if (metric.answerCount === 0) return t('statusDnsNoRecord');
  return isDnsResolutionSuccess(metric) ? t('statusDnsAvailable') : t('statusDnsMixed');
}

function getDnsCsvTransportMetric(metric, transport) {
  if (!metric?.tested) return null;
  if (metric.transportMode === 'independent' && metric.transportChecks) return metric.transportChecks[transport] || null;
  if (transport === 'udp' && metric.udpFallback) return metric.udpFallback;
  if (transport === 'tcp' && metric.tcpFallback) return metric.tcpFallback;
  return metric.transport === transport ? metric : null;
}

function getDnsCsvTransportOutcome(metric, transport) {
  const check = getDnsCsvTransportMetric(metric, transport);
  return check ? getDnsCsvOutcome(check) : '';
}

function getDnsCsvTransportLatency(metric, transport, percentileValue = 50) {
  const check = getDnsCsvTransportMetric(metric, transport);
  if (!check?.responded) return '';
  if (percentileValue === 95) {
    return (Array.isArray(check.samplesMs) ? percentile(check.samplesMs, 95) : null) ?? check.p95Ms ?? '';
  }
  return Number.isFinite(check.ms) ? check.ms : '';
}

function getDnsCsvOutcomeCounts(metric) {
  return Object.entries(metric?.replyOutcomes || {})
    .filter(([, count]) => Number.isFinite(count) && count > 0)
    .map(([outcome, count]) => `${outcome} ×${count}`)
    .join(', ');
}

function getDnsCsvSampleOutcomes(metric) {
  if (!metric?.tested) return '';
  if (metric.transportMode === 'independent' && metric.transportChecks) {
    return ['udp', 'tcp']
      .map((transport) => {
        const outcomes = getDnsCsvOutcomeCounts(metric.transportChecks[transport]);
        return outcomes ? `${transport.toUpperCase()}: ${outcomes}` : '';
      })
      .filter(Boolean)
      .join(' | ');
  }
  const parts = [];
  if (metric.udpFallback) {
    const outcomes = getDnsCsvOutcomeCounts(metric.udpFallback);
    if (outcomes) parts.push(`UDP: ${outcomes}`);
  }
  const primaryOutcomes = getDnsCsvOutcomeCounts(metric);
  if (primaryOutcomes) parts.push(`${metric.transport ? metric.transport.toUpperCase() : 'DNS'}: ${primaryOutcomes}`);
  if (metric.tcpFallback) {
    const outcomes = getDnsCsvOutcomeCounts(metric.tcpFallback);
    if (outcomes) parts.push(`TCP: ${outcomes}`);
  }
  return parts.join(' | ');
}

function downloadCsv() {
  if (!state.results.length) return;
  const columns = [
    t('csvServer'), t('csvAddress'), t('csvResolvedIp'), t('csvPingMs'), t('csvPingReplies'), t('csvPingLoss'),
    t('csvRouteStatus'), t('csvDnsTransport'), t('csvDnsResolution'), t('csvDnsUdp'), t('csvDnsTcp'),
    t('csvDnsUdpP50'), t('csvDnsUdpP95'), t('csvDnsTcpP50'), t('csvDnsTcpP95'),
    t('csvDnsRttMs'), t('csvDnsP95'), t('csvDnsReplies'), t('csvDnsOutcomes'), t('csvDnsRetries'), t('csvDnsTimeout'),
    t('csvDnsWarmup'), t('csvDnsCacheProbe'), t('csvQueryDomain'), t('csvRecordType'), t('csvDnsAnswer'), t('csvStatus'),
  ];
  const responseCount = (metric) => {
    if (!metric?.tested || metric.skipped) return '';
    if (!Number.isInteger(metric.replies)) return '≥1';
    return `${metric.replies}/${metric.attempts || 1}`;
  };
  const rows = state.results.map((result) => {
    const metric = result.dns;
    const status = resultStatus(result).label;
    const cacheComparison = metric?.cacheComparison;
    const warmup = metric?.warmup;
    const transportLabel = metric?.transportMode === 'independent'
      ? t('transportIndependentShort')
      : (metric?.transport ? t(metric.transport === 'tcp' ? 'dnsTransportTcp' : 'dnsTransportUdp') : '');
    const warmupLabel = warmup?.attempted
      ? (warmup.responded
        ? `${warmup.rcodeName || 'NOERROR'}${Number.isFinite(warmup.ms) ? ` · ${formatMs(warmup.ms)} ${t('milliseconds')}` : ''}`
        : (warmup.errorCode || t('noReply')))
      : '';
    const cacheLabel = cacheComparison?.cacheHit
      ? t('dnsCacheCompareDetail', {
        hit: getDnsSummaryOutcome(cacheComparison.cacheHit),
        miss: getDnsSummaryOutcome(cacheComparison.cacheMiss),
      })
      : (cacheComparison?.errorCode || '');
    const routeLabel = result.routeAvailable === false
      ? t('familyRouteUnavailable', { family: result.family || '—' })
      : (result.routeAvailable === true ? t('csvRouteAvailable', { family: result.family || '—' }) : '');
    return [
      getLocalizedResultName(result),
      result.address,
      result.ip || '',
      result.ping?.reachable && Number.isFinite(result.ping.ms) ? result.ping.ms : '',
      responseCount(result.ping),
      Number.isFinite(result.ping?.lossPercent) ? result.ping.lossPercent : '',
      routeLabel,
      transportLabel,
      metric?.tested ? getDnsCsvOutcome(metric) : '',
      getDnsCsvTransportOutcome(metric, 'udp'),
      getDnsCsvTransportOutcome(metric, 'tcp'),
      getDnsCsvTransportLatency(metric, 'udp', 50),
      getDnsCsvTransportLatency(metric, 'udp', 95),
      getDnsCsvTransportLatency(metric, 'tcp', 50),
      getDnsCsvTransportLatency(metric, 'tcp', 95),
      metric?.responded && Number.isFinite(metric.ms) ? metric.ms : '',
      metric?.responded && Array.isArray(metric.samplesMs) ? percentile(metric.samplesMs, 95) ?? '' : '',
      responseCount(metric),
      getDnsCsvSampleOutcomes(metric),
      Number.isFinite(metric?.retryCount) ? metric.retryCount : '',
      Number.isFinite(metric?.effectiveTimeoutMs) ? metric.effectiveTimeoutMs : '',
      warmupLabel,
      cacheLabel,
      state.lastSettings.domain,
      state.lastSettings.recordType,
      metric?.rcodeName || (metric?.tested ? translateBackendError(metric.error) || '' : ''),
      status,
    ];
  });
  const csv = [columns, ...rows].map((row) => row.map(escapeCsvCell).join(';')).join('\r\n');
  const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `dns-pulse-${new Date().toISOString().replace(/[:.]/g, '-')}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}
function bindEvents() {
  elements.selectAllButton.addEventListener('click', toggleVisibleProviderSelection);
  elements.providerSearch.addEventListener('input', applyProviderFilters);
  elements.favoritesFilterButton.addEventListener('click', () => {
    state.showFavoritesOnly = !state.showFavoritesOnly;
    applyProviderFilters();
  });
  elements.addCustomButton.addEventListener('click', addCustomServers);
  elements.customInput.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') addCustomServers();
  });
  elements.runTestButton.addEventListener('click', () => runTest());
  elements.cancelTestButton.addEventListener('click', cancelCurrentTest);
  elements.retryFailedButton.addEventListener('click', retryFailedServers);
  elements.resultFilterButtons.forEach((button) => {
    button.addEventListener('click', () => setResultFilter(button.dataset.resultFilter));
  });
  elements.autoRunToggle.addEventListener('change', () => saveSettings({ resetAutoTimer: true }));
  const settingInputs = [elements.recordType, elements.attempts, elements.timeoutMs, elements.testMode, elements.concurrency, elements.dnsTransportMode, elements.warmupDns, elements.cacheProbe];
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
    elements.dnsTransportMode.value = DEFAULT_SETTINGS.transportMode;
    elements.warmupDns.checked = DEFAULT_SETTINGS.warmup;
    elements.cacheProbe.checked = DEFAULT_SETTINGS.cacheProbe;
    elements.autoInterval.value = String(DEFAULT_SETTINGS.intervalSeconds);
    elements.autoRunToggle.checked = DEFAULT_SETTINGS.autoRun;
    elements.queryDomain.removeAttribute('aria-invalid');
    saveSettings({ resetAutoTimer: true });
    showToast(t('resetToast'));
  });
  elements.sortButton.addEventListener('click', () => setSorting(state.sorting === 'dns' ? 'ping' : 'dns', false));
  elements.sortHeaderButtons.forEach((button) => {
    button.addEventListener('click', () => setSorting(button.dataset.sortKey));
  });
  elements.exportButton.addEventListener('click', downloadCsv);
  elements.copyBestDnsButton.addEventListener('click', copyBestDnsAddress);
  elements.providerDialogBody.addEventListener('click', (event) => {
    const endpointButton = event.target.closest('[data-copy-endpoint]');
    if (endpointButton) {
      copyDnsEndpoint(endpointButton.dataset.copyEndpoint);
      return;
    }
    const copyButton = event.target.closest('[data-copy-address]');
    if (copyButton) copyDnsAddress(copyButton.dataset.copyAddress);
  });
  elements.diagnosticsButton.addEventListener('click', showDiagnosticsPanel);
  elements.closeDiagnosticsButton.addEventListener('click', () => {
    elements.diagnosticsPanel.hidden = true;
    elements.diagnosticsButton.setAttribute('aria-expanded', 'false');
  });
  elements.exportReportButton.addEventListener('click', downloadDiagnosticReport);
  [elements.includePublicIpInReport, elements.includeReportResolverAddresses, elements.includeReportSystemDns, elements.includeReportQueryDomain]
    .forEach((input) => input.addEventListener('change', () => {
      if (elements.supportReportDialog.open) renderSupportReportPreview();
    }));
  elements.copySupportReportButton.addEventListener('click', copySupportReport);
  elements.downloadSupportReportButton.addEventListener('click', downloadSupportReport);
  elements.closeSupportReportButton.addEventListener('click', () => {
    if (typeof elements.supportReportDialog.close === 'function') elements.supportReportDialog.close();
    else elements.supportReportDialog.removeAttribute('open');
  });
  elements.supportReportDialog.addEventListener('click', (event) => {
    if (event.target === elements.supportReportDialog && typeof elements.supportReportDialog.close === 'function') elements.supportReportDialog.close();
  });
  elements.refreshNetworkProfileButton.addEventListener('click', refreshNetworkProfile);
  elements.confirmNetworkRouteButton?.addEventListener('click', confirmNetworkRouteChange);
  elements.queryRouterProfileButton?.addEventListener('click', queryRouterWanProfile);
  elements.routerApiProtocol?.addEventListener('change', () => {
    const nextDefaultPort = elements.routerApiProtocol.value === 'https' ? '49443' : '49000';
    if (!elements.routerApiPort.value || ['49000', '49443'].includes(elements.routerApiPort.value)) elements.routerApiPort.value = nextDefaultPort;
  });
  elements.closeProviderDialogButton.addEventListener('click', () => {
    if (typeof elements.providerDialog.close === 'function') elements.providerDialog.close();
    else elements.providerDialog.removeAttribute('open');
  });
  elements.providerDialog.addEventListener('click', (event) => {
    if (event.target === elements.providerDialog && typeof elements.providerDialog.close === 'function') elements.providerDialog.close();
  });
  elements.resultsBody.addEventListener('click', (event) => {
    const toggleButton = event.target.closest('[data-toggle-provider]');
    if (toggleButton) {
      const providerId = toggleButton.dataset.toggleProvider;
      if (state.expandedProviders.has(providerId)) state.expandedProviders.delete(providerId);
      else state.expandedProviders.add(providerId);
      renderTable();
      return;
    }
    const providerInfoButton = event.target.closest('[data-provider-info]');
    if (providerInfoButton) {
      const provider = PROVIDERS.find((item) => item.id === providerInfoButton.dataset.providerInfo);
      if (provider) openProviderDetails(provider);
      return;
    }
    const customInfoButton = event.target.closest('[data-custom-info]');
    if (customInfoButton) openProviderDetails(null, customInfoButton.dataset.customInfo);
  });
  document.addEventListener('click', (event) => {
    if (event.target.closest('[data-open-diagnostics]')) showDiagnosticsPanel();
  });
  elements.languageRuButton.addEventListener('click', () => setLanguage('ru'));
  elements.languageEnButton.addEventListener('click', () => setLanguage('en'));
  elements.checkUpdatesButton.addEventListener('click', () => checkForAppUpdates());
  elements.openReleasesButton.addEventListener('click', () => openAppRelease());
}

function applyServerProfile(profile) {
  const servers = Array.isArray(profile?.servers) ? profile.servers : [];
  const providerByAddress = new Map();
  for (const provider of PROVIDERS) {
    for (const address of provider.addresses) providerByAddress.set(address.toLowerCase(), provider.id);
  }
  state.selectedProviders.clear();
  state.customServers = [];
  const seen = new Set();
  for (const item of servers.slice(0, 96)) {
    const address = typeof item?.address === 'string' ? item.address.trim() : '';
    if (!address || address.length > 253) continue;
    const key = address.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const providerId = providerByAddress.get(key);
    if (providerId) {
      state.selectedProviders.add(providerId);
    } else {
      state.customServers.push({ name: 'Пользовательский', address, ip: null, resolving: true, error: null });
    }
  }
  saveServerSelection();
  renderProviders();
  renderCustomTags();
  updateSelectedCount();
  markSettingsChanged();
  window.dispatchEvent(new Event('dnspulse:servers-change'));
  const pending = state.customServers.filter((server) => server.resolving);
  if (pending.length) resolveCustomServers(pending);
  if (profile?.settings && typeof profile.settings === 'object') applySettingsProfile(profile.settings);
}

function applySettingsProfile(settings) {
  if (typeof settings.domain === 'string' && settings.domain.length <= 253) elements.queryDomain.value = settings.domain;
  const mappings = [
    [elements.recordType, settings.recordType],
    [elements.attempts, settings.attempts],
    [elements.timeoutMs, settings.timeoutMs],
    [elements.testMode, settings.mode],
    [elements.concurrency, settings.concurrency],
    [elements.dnsTransportMode, settings.transportMode],
    [elements.autoInterval, settings.intervalSeconds],
  ];
  for (const [select, value] of mappings) {
    if (Array.from(select.options).some((option) => option.value === String(value))) select.value = String(value);
  }
  if (typeof settings.warmup === 'boolean') elements.warmupDns.checked = settings.warmup;
  if (typeof settings.cacheProbe === 'boolean') elements.cacheProbe.checked = settings.cacheProbe;
  if (typeof settings.autoRun === 'boolean') elements.autoRunToggle.checked = settings.autoRun;
  saveSettings({ resetAutoTimer: true });
}

function setAutoRun(enabled, intervalSeconds) {
  const interval = Number(intervalSeconds);
  if ([30, 60, 120, 300].includes(interval)) elements.autoInterval.value = String(interval);
  elements.autoRunToggle.checked = Boolean(enabled);
  saveSettings({ resetAutoTimer: true });
}

window.DNSPulse = {
  t,
  getLanguage: () => state.language,
  translateBackendError,
  getProviders: () => PROVIDERS.map((provider) => ({ ...provider, name: getProviderName(provider), addresses: [...provider.addresses], addressesV6: [...(provider.addressesV6 || [])] })),
  getInternetProviderLabel,
  getApproximateLocation: () => state.approximateLocation ? { ...state.approximateLocation } : null,
  isExternalIpChecked: () => state.externalIpChecked,
  getSelectedProviderIds: () => [...state.selectedProviders],
  getSelectedServers: () => getSelectedServers().map(({ name, address }) => ({ name, address })),
  getSettings: () => ({ ...readSettings() }),
  applyServerProfile,
  applySettingsProfile,
  setAutoRun,
  runTest,
  openDiagnostics: showDiagnosticsPanel,
  openSupportReportPreview: showSupportReportPreview,
};

function start() {
  try {
    restoreLanguage();
    restoreSettings();
    restoreServerSelection();
    renderProviders();
    renderCustomTags();
    bindEvents();
    updateSelectedCount();
    configureAutoRun();
    checkForAppUpdates();
    const pendingCustomServers = state.customServers.filter((server) => server.resolving);
    if (pendingCustomServers.length) resolveCustomServers(pendingCustomServers);
    const profileRequestId = ++state.profileRequestId;
    armNetworkProfileDeadline(profileRequestId, 5500);
    loadAppInfo();
    Promise.allSettled([loadNetworkProfile(profileRequestId), loadExternalNetworkInfo(profileRequestId)])
      .finally(() => completeNetworkProfileLookups(profileRequestId))
      .catch(() => {});
    if (state.routePollTimer) clearInterval(state.routePollTimer);
    state.routePollTimer = setInterval(pollNetworkRoute, 60_000);
    runTest();
  } catch (error) {
    state.startupError = error?.stack || String(error);
    throw error;
  }
}

start();

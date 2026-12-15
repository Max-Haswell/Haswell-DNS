'use strict';

(() => {
  const app = window.DNSPulse;
  if (!app) return;

  const STORAGE = {
    history: 'dns-pulse-history-v1',
    profiles: 'dns-pulse-server-profiles-v1',
    monitor: 'dns-pulse-monitor-v1',
    speedServer: 'dns-pulse-speed-server-v1',
    speedOptions: 'dns-pulse-speed-options-v1',
    pingLab: 'dns-pulse-ping-lab-v1',
    speedSchedule: 'dns-pulse-speed-schedule-v1',
    domainWatch: 'dns-pulse-domain-watch-v1',
  };
  const HISTORY_LIMIT = 60;
  const SPEED_HISTORY_LIMIT = 30;
  const PROFILE_LIMIT = 20;
  const PROFILE_SERVER_LIMIT = 96;
  const FAMILY_TEST_SERVER_LIMIT = 128;
  const PROFILE_FORMAT = 'dns-pulse-server-profiles';
  const IPV4_PATTERN = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/;
  const TAB_KEYS = ['history', 'secure', 'domain', 'families', 'trace', 'ping', 'speed', 'profiles', 'monitor', 'report'];
  const TEXT = {
    ru: {
      suiteTitle: 'Дополнительные инструменты',
      suiteDescription: 'История измерений, защищённый DNS, IPv4/IPv6, мониторинг и отчёт для поддержки.',
      tabHistory: 'История', tabSecure: 'DoH / DoT', tabDomain: 'Домен', tabFamilies: 'IPv4 / IPv6', tabTrace: 'Маршрут', tabPing: 'Ping Lab', tabSpeed: 'Скорость', tabProfiles: 'Профили', tabMonitor: 'Мониторинг', tabReport: 'Отчёт',
      historyTitle: 'История запусков', historyDescription: 'Локальная история DNS-проверок и замеров скорости. Хранится только в этом браузере.', clearHistory: 'Очистить историю',
      historyRuns: 'DNS-запуски', historyAvailability: 'Доступность DNS', historyLatency: 'Медианный DNS RTT', speedLatency: 'Задержка',
      dnsLatencyChart: 'DNS RTT по запускам', dnsAvailabilityChart: 'Ответы DNS и NOERROR', speedChart: 'Интернет-тесты скорости',
      dnsP50Series: 'p50', dnsP95Series: 'p95', dnsReplySeries: 'Ответили', dnsOkSeries: 'NOERROR', downloadSeries: 'Загрузка', uploadSeries: 'Отдача',
      historyEmpty: 'История появится после завершения теста DNS.', speedHistoryEmpty: 'Запустите тест скорости, чтобы построить график.',
      dnsHistoryHeading: 'DNS-тесты', speedHistoryHeading: 'Тесты скорости', speedHistoryMeta: 'Путь · потоки · проходы · лимит/проход', speedTraffic: 'Трафик', timeColumn: 'Время', respondersColumn: 'DNS ответили', successColumn: 'NOERROR', p50Column: 'p50', p95Column: 'p95', durationColumn: 'Длительность', downloadColumn: 'Загрузка', uploadColumn: 'Отдача',
      historyClearConfirm: 'Удалить сохранённую историю DNS и скорости?', historyCleared: 'История очищена.',
      secureTitle: 'Проверка DoH и DoT', secureDescription: 'Запросы идут с компьютера, на котором запущен DNS Pulse. DoH/DoT шифруют DNS-запросы и могут помочь при DNS-фильтрации, если доступен сам резолвер. Это не VPN и не гарантия обхода DPI, блокировки IP или самого DNS-сервера; проверка показывает доступность с вашей сети.',
      secureDomain: 'Домен для запроса', secureRecordType: 'Тип записи', secureProviders: 'DNS-провайдеры', secureRun: 'Проверить DoH / DoT', secureInitial: 'Выберите провайдеров и запустите проверку.', secureLoading: 'Проверяем HTTPS, TLS-сертификаты и DNS-ответы…', secureTruncated: 'усечённый DNS-ответ',
      providerColumn: 'Провайдер', dohColumn: 'DoH', dohCertColumn: 'Сертификат DoH', dotColumn: 'DoT', dotCertColumn: 'Сертификат DoT', notSupported: 'Не поддерживается в каталоге', notChecked: 'Не проверялся',
      certValid: 'Сертификат действителен', certInvalid: 'Сертификат недействителен', certExpires: 'до {date} · ещё {days} дн.', certExpired: 'срок действия истёк', certUnknown: 'Срок действия не определён', certChainTrusted: 'Цепочка доверена', certChainUntrusted: 'Цепочка не доверена', certSan: 'SAN', certIssuer: 'Издатель', certSubject: 'Субъект', certHostMatch: 'Имя узла совпадает', certHostMismatch: 'Имя узла не совпадает', certFingerprint: 'SHA-256 отпечаток', certNoSans: 'SAN не указан',
      dnssecTitle: 'Проверка DNSSEC домена', dnssecDescription: 'Проверяем домен через Cloudflare DoH с флагом DNSSEC и сверяем результат на подписанном и заведомо ошибочном контрольных доменах. Это проверяет валидацию резолвера, а не заменяет аудит DNS-зоны.', dnssecRun: 'Проверить DNSSEC', dnssecLoading: 'Проверяем домен и контрольные записи…', dnssecInitial: 'DNSSEC пока не проверялся.', dnssecResolverValidates: 'Контрольные проверки показывают, что резолвер валидирует DNSSEC.', dnssecResolverNotValidated: 'Контрольные проверки не подтвердили валидацию DNSSEC.', dnssecSelectedDomain: 'Выбранный домен', dnssecSignedControl: 'Подписанный контроль', dnssecBogusControl: 'Ошибочный контроль', dnssecAdFlag: 'Флаг AD', dnssecRejected: 'Отклонён резолвером', dnssecNotRejected: 'Не отклонён или нет ответа', dnssecRcode: 'Ответ: {rcode}', yes: 'да', no: 'нет',
      domainLabTitle: 'Комплексная диагностика домена', domainLabDescription: 'Проверяет делегирование и DNSSEC, приватность ECS, DoQ/HTTP/3, bootstrap, NAT64, различия резолверов, авторитетные NS, wildcard/CNAME, negative caching и почтовые DNS-записи. Результаты — подсказки, не сертификат безопасности. Проверяемый домен и случайные probe-имена отправляются Cloudflare DoH; сравнение публичных ответов также обращается к Google. Трассировка напрямую опрашивает DNS-серверы, а локальные DNS-пробы выполняются с этого компьютера.', domainLabDomain: 'Домен', domainLabSelector: 'DKIM selector', domainLabBootstrap: 'Hostname DoH/DoT', domainLabDoqHost: 'DoQ сервер', domainLabRun: 'Запустить аудит', domainLabLoading: 'Проверяем DNS-цепочку и связанные записи…', domainLabInitial: 'Введите домен и запустите аудит.', domainLabDelegation: 'Цепочка делегирования', domainLabDnssecChain: 'Цепочка DNSSEC', domainLabEcs: 'Проверка ECS', domainLabQuic: 'DoQ / DoH HTTP/3', domainLabBootstrapCard: 'Bootstrap hostname', domainLabNat64: 'DNS64 / NAT64', domainLabSplit: 'Split-horizon', domainLabGeo: 'Геозависимые ответы', domainLabAuthoritative: 'Согласованность NS / lame delegation', domainLabWildcard: 'Wildcard / synthetic DNS', domainLabCname: 'CNAME chain', domainLabNegative: 'Negative cache / serve-stale', domainLabMail: 'Почтовые записи и DANE', domainLabFailoverTitle: 'Симуляция DNS failover', domainLabResolvers: 'DNS-резолверы по порядку (IP через запятую)', domainLabFailoverRun: 'Проверить порядок', domainLabFailoverInitial: 'Симуляция только отправляет запросы по порядку и не меняет настройки ОС.', domainLabAxfrTitle: 'Проверка AXFR зоны', domainLabAxfrWarning: 'Запускайте только для зоны, которой вы управляете. Проверка отправляет один ограниченный DNS zone-transfer запрос к её авторитетному NS.', domainLabAxfrConfirm: 'Я управляю этой зоной и разрешаю проверку AXFR', domainLabAxfrRun: 'Проверить AXFR', domainLabAxfrDenied: 'Передача зоны не обнаружена (или сервер недоступен).', domainLabAxfrAllowed: 'AXFR разрешён: зона передала записи.', domainLabEnvironmentTitle: 'Локальный DNS / VPN аудит', domainLabEnvironmentRun: 'Проверить конфигурацию', domainLabWatchTitle: 'Мониторинг изменений DNS', domainLabWatchEnable: 'Следить, пока приложение открыто', domainLabWatchInterval: 'Интервал снимков', domainLabWatchStatusOff: 'Мониторинг выключен.', domainLabWatchStatusOn: 'Следующая проверка: {time}.', domainLabWatchNow: 'Снять DNS snapshot', domainLabWatchExport: 'Экспортировать журнал (как есть)', domainLabWatchNoEvents: 'Изменений DNS пока нет.', domainLabWatchEvent: 'Изменение DNS', domainLabExportPackage: 'Скачать обезличенный JSON-пакет', domainLabExported: 'Обезличенный диагностический пакет подготовлен.', domainLabSensitiveNote: 'Обезличенный JSON-пакет скрывает домены, IP-адреса и локальные интерфейсы и не отправляется автоматически. Отдельный экспорт журнала содержит исходные домены и DNS-записи.', domainLabNoResult: 'Нет данных', domainLabResponse: 'ответ', domainLabAvailable: 'доступен', domainLabUnavailable: 'недоступен', domainLabPotential: 'возможен', domainLabYes: 'да', domainLabNo: 'нет', domainLabUnsupported: 'не поддерживается в этой системе', domainLabUnknown: 'не удалось определить', domainLabRecordType: 'Тип записи в цепочке', domainLabLanResolvers: 'LAN DNS IP (необязательно, до 4)', domainLabVpnResolvers: 'VPN DNS IP (необязательно, до 4)', domainLabFailoverDescription: 'Укажите резолверы в порядке предпочтения. Для проверки восстановления поставьте недоступный адрес первым.', domainLabAxfrZone: 'Зона, которой вы управляете', domainLabEnvironmentDescription: 'Показывает DNS ОС, активные маршруты и обнаруженные VPN-интерфейсы. Настройки Secure DNS браузера страница прочитать не может.', domainLabWatchDescription: 'Пока DNS Pulse открыт, сравнивает A/AAAA/MX/NS/CAA и сообщает об изменениях. TTL-колебания не считаются изменением.', domainLabWatchNotifications: 'Разрешить уведомления', domainLabWatchSnapshotting: 'Получаем DNS-снимок…', domainLabWatchBaseline: 'Базовый DNS-снимок сохранён.', domainLabWatchUnchanged: 'Изменений DNS нет.', domainLabWatchChanged: 'Обнаружены изменения в {count} типах записей.', domainLabWatchStatusError: 'Не удалось снять DNS-снимок: {error}', domainLabWatchPermissionGranted: 'Уведомления разрешены.', domainLabWatchPermissionDenied: 'Уведомления заблокированы в настройках браузера.', domainLabWatchPermissionDefault: 'Разрешение будет запрошено только после нажатия кнопки.', domainLabWatchPermissionUnsupported: 'Этот браузер не поддерживает системные уведомления.', domainLabFailoverLoading: 'Проверяем резолверы по порядку…', domainLabFailoverRecovery: 'Восстановление через {resolver} за {time} мс.', domainLabFailoverNone: 'Ни один резолвер не ответил корректно.', domainLabAxfrLoading: 'Отправляем ограниченный AXFR-запрос одному авторитетному серверу…', domainLabAxfrNeedsConsent: 'Подтвердите управление зоной перед проверкой.', domainLabEnvironmentLoading: 'Собираем локальный DNS- и VPN-профиль…', domainLabEnvironmentError: 'Не удалось получить локальный DNS-профиль: {error}', domainLabDnssecAt: 'Место сбоя: {zone}', domainLabRoot: 'Корневые серверы', domainLabRecursive: 'Рекурсивный DoH', domainLabAnswer: 'Ответ авторитетного сервера', domainLabSource: 'Источник', domainLabStatus: 'Статус', domainLabNote: 'Примечание', domainLabNoAddresses: 'IP-адреса не получены', domainLabNoChanges: 'Событий DNS пока нет.', domainLabAdded: 'Добавлено', domainLabRemoved: 'Удалено', domainLabAnonymized: 'обезличено', domainLabRecords: 'записей', domainLabRecoveryTime: 'Время восстановления', domainLabBytes: 'байт', domainLabDnssecValidated: 'цепочка подтверждена', domainLabDnssecUnsigned: 'неподписанная делегация', domainLabDnssecIssue: 'не удалось подтвердить', domainLabNoDnssecResult: 'Цепочка DNSSEC недоступна.', domainLabCertificateDetails: 'Цепочка сертификатов', domainLabChainTruncated: 'Показаны корень, часть первых зон и целевая зона; промежуточные DNS-метки ограничены, поэтому полная цепочка не подтверждена.', domainLabResolver: 'Резолвер', domainLabSystemResolver: 'Системный резолвер', domainLabConfiguredResolver: 'Настроенный резолвер', domainLabLanResolver: 'LAN резолвер', domainLabVpnResolver: 'VPN резолвер', domainLabCloudflare: 'Cloudflare DoH', domainLabGoogle: 'Google DoH', domainLabNonPublicAnswers: 'Непубличные IP-ответы обнаружены', domainLabSystemDns: 'Системные DNS', domainLabLocalAddress: 'Локальный IP', domainLabNsResult: 'Ответ NS', domainLabRcodeError: 'RCODE / ошибка', domainLabRtt: 'RTT', domainLabOwner: 'Имя записи', domainLabParentDelegation: 'Делегация зоны', domainLabAuthoritativeZone: 'Авторитетная зона', domainLabTld: 'Домен верхнего уровня', domainLabSynthesis: 'Синтез AAAA', domainLabActiveInterface: 'Активный интерфейс', domainLabRouteKinds: 'Типы маршрутов', domainLabVpnInterfaces: 'VPN-интерфейсы', domainLabVpnActive: 'VPN-маршрут активен', domainLabUpstream: 'Обнаруженный upstream', domainLabResolverLimit: 'Проверьте количество резолверов: максимум четыре LAN/VPN или восемь для failover.',
      familyTitle: 'Отдельные тесты IPv4 и IPv6', familyDescription: 'Проверяем доступность DNS-резолвера отдельно через IPv4 и IPv6. По каждому пути отправляются запросы A и AAAA: тип ответа не зависит от семейства IP, по которому доступен резолвер.', familyRun: 'Сравнить IPv4 / IPv6 и A / AAAA', familyLoading: 'Проверяем адреса резолверов и записи…', familyInitial: 'Запустите сравнение, чтобы увидеть A- и AAAA-ответы по каждому IP-пути.', familyV4Title: 'Путь к DNS-резолверам по IPv4', familyV6Title: 'Путь к DNS-резолверам по IPv6', resolverColumn: 'DNS-резолвер', aRecordsColumn: 'A · IPv4-записи', aaaaRecordsColumn: 'AAAA · IPv6-записи', noFamilyServers: 'Нет выбранных адресов для этого семейства IP.', noRecords: 'NOERROR · записей нет', noDnsReply: 'DNS-ответ не получен',
      traceTitle: 'Трассировка маршрута', traceDescription: 'Показывает сетевые узлы по пути до выбранного DNS-резолвера. Звёздочки означают, что узел не ответил на трассировочный запрос; они не доказывают потерю обычного DNS-трафика.', traceTarget: 'DNS-резолвер', traceRun: 'Построить маршрут', traceLoading: 'Трассируем маршрут…', traceInitial: 'Выберите адрес и запустите трассировку.', traceUnavailable: 'Утилита трассировки недоступна.', traceResolveFailed: 'Не удалось разрешить имя цели в IP-адрес.', traceResolved: 'Целевой IP: {address}',
      pingLabTitle: 'Непрерывный Ping Lab', pingLabDescription: 'Параллельно измеряет ICMP и TCP connect к портам 53, 853 и 443, показывает потери, всплески и синхронную историю проб. Ping не является DNS-запросом: молчание узла или хопа не доказывает потерю DNS.', pingTargets: 'Цели (до четырёх)', pingDuration: 'Длительность', pingFamily: 'IP-путь', pingFamilyCompare: 'Сравнить IPv4 / IPv6', pingPacketSize: 'Размер ICMP payload, байт', pingSource: 'Интерфейс / VPN (исходный IP)', pingNoSource: 'Автовыбор ОС', pingDontFragment: 'Запретить фрагментацию для IPv4', pingCheckRateLimit: 'Сравнить частый и редкий ICMP-интервал', pingCheckMtu: 'Оценить MTU с DF-пробами', pingIncludeTrace: 'Добавить трассировку маршрута', pingRun: 'Запустить Ping Lab', pingStop: 'Остановить', pingLoadingTargets: 'Загружаем шлюз, системный DNS и контрольные узлы…', pingNoTargets: 'Нет доступных целей. Добавьте DNS-узел или обновите список.', pingRunning: 'Ping идёт · {elapsed} с · получено {samples} сэмплов', pingComplete: 'Завершено · {time} · {duration} с', pingChartTitle: 'ICMP RTT по времени', pingResultsTitle: 'Сводка ICMP / TCP', pingLoss: 'Потери', pingJitter: 'Jitter / разброс', pingLossStreak: 'макс. серия: {count}', speedPingMinMax: 'min–max {min}–{max} мс', pingPorts: 'TCP connect · 53 / 853 / 443', pingConnected: 'соединение', pingRefused: 'отказ / недоступен', pingMtu: 'Оценка MTU', pingMtuInconclusive: 'MTU не определён: ICMP-фильтрация тоже возможна', pingDfUnsupported: 'ОС не позволяет гарантировать запрет фрагментации для этой пробы.', pingRateLimit: 'Возможный rate limiting ICMP', pingRateLimitNo: 'Явный rate limiting не обнаружен', pingRateLimitInconclusive: 'Сравнение интервалов неубедительно', pingRateLimitSamples: 'часто {fast} · редко {spaced}', pingRouteChanged: 'Маршрут изменился во время измерения — повторите тест в стабильной сети.', pingRouteNetwork: 'Сетевой маршрут', pingRouteStable: 'Изменение маршрута не обнаружено.', pingTraceCaveat: 'Промежуточный хоп может не отвечать на traceroute; это не свидетельствует о потере DNS.', pingAlertsTitle: 'Пороговые оповещения и события', pingAlertP95: 'P95 RTT, мс', pingAlertLoss: 'Потери, %', pingPermission: 'Разрешить уведомления', pingExportEvents: 'Экспорт событий CSV', pingEventsEmpty: 'Событий пока нет.', pingAlertHigh: 'Порог превышен', pingAlertRecovered: 'Показатели вернулись в пределы', pingEventTime: 'Время', pingEventTarget: 'Цель', pingEventType: 'Событие', pingEventValue: 'Показатель', pingRefreshTargets: 'Обновить цели',
      speedTitle: 'Тест скорости интернета', speedSettingsTitle: 'Настройки теста скорости', speedSettingsDescription: 'Дополнительные параметры, история и сравнения для теста скорости. Обычный запуск — кнопкой GO; выбранные параметры применяются и там.', speedLoading: 'Проверяем узлы, кратко калибруем доступные цели и строим график. Длительность зависит от режима, сети и выбранного общего лимита…', speedInitial: 'Тест не запускался.', speedPing: 'ICMP ping', speedPingNoReply: 'ICMP-ответ не получен; сервер может блокировать ping.', speedLatency: 'HTTP TTFB', speedLatencyUnderDownload: 'под загрузкой', speedLatencyUnderUpload: 'под отдачей', speedLatencyAfter: 'после теста', speedRepeatRange: 'Разброс повторов', speedDownload: 'Скорость загрузки', speedUpload: 'Скорость отдачи', speedMbit: 'Мбит/с', speedFailure: 'Ошибка измерения: {error}', speedPartialTransfer: 'Часть потоков не завершилась; скорость рассчитана по успешным.', speedTestComplete: 'Измерение завершено · {time}', speedServer: 'Тестовый узел', speedServerDetails: 'Оператор: {sponsor} · HTTP TTFB {latency} мс', speedServerCommunity: 'Выбран по краткой проверке отклика и пропускной способности.', speedServerManual: 'Узел выбран вручную; доступность проверена перед тестом.', speedServerDistance: 'Расстояние приблизительно оценивается по опубликованному расположению узла.', speedServerFallback: 'Резервный узел Cloudflare с автоматической маршрутизацией.', speedServerCustom: 'Сервер задан пользователем; трафик получает его оператор.', speedTestNote: 'Быстрый, стандартный и точный режимы меняют длительность калибровки и число сэмплов. Выбранный общий лимит ограничивает весь запуск: калибровки, повторы и сравнения. TCP/ TLS/HTTP timing и ICMP ping — разные метрики. Принимающий сервер получает тестовый трафик и случайные данные отдачи; ОС выбирает маршрут, если не привязать исходный IP.', speedData: 'Передано {bytes} · потоки {completed}/{streams}',
      speedModeLabel: 'Режим точности', speedModeQuick: 'Быстрый', speedModeStandard: 'Стандартный', speedModeAccurate: 'Точный', speedEstimate: 'Оценка: до {traffic} МБ · примерно {duration} с; фактическое время зависит от сети.', speedFullDuplex: 'Загрузка и отдача одновременно (full duplex)', speedSourceLabel: 'Интерфейс / VPN', speedSourceAuto: 'Маршрут ОС (авто)', speedCustomServer: 'Свой LibreSpeed-совместимый HTTPS-сервер', speedCustomServerPlaceholder: 'https://speed.example.net/', speedCustomServerHint: 'Используются типовые backend/garbage.php, empty.php и getIP.php; оператор сервера получит измерительный трафик.', speedCustomRequiresHttps: 'Укажите корректный HTTPS URL без логина и пароля.', speedConnectionTimings: 'DNS {dns} · TCP {tcp} · TLS {tls} · HTTP TTFB {ttfb} мс', speedNoStageTiming: 'нет данных', speedBufferbloat: 'Рост ICMP P95 под нагрузкой', speedBufferbloatUnavailable: 'ICMP под нагрузкой недоступен; оценка bufferbloat неполная.', speedQualityWarning: 'Измерение могло быть искажено: {reasons}. Предлагаем повторить его при стабильном маршруте, видимой вкладке и низкой нагрузке.', speedRouteChanged: 'маршрут сменился', speedHighLoad: 'высокая нагрузка CPU/JS', speedHiddenDuring: 'вкладка была в фоне', speedRepeatNow: 'Повторить тест', speedCi95: '95% ДИ среднего', speedSpeedPercentiles: 'Скорость сэмплов P10 / P50 / P90', speedDrops: 'Провалов ниже половины P50', speedSampleTimeline: 'временной график', speedSampleCount: 'сэмплов: {count}', speedDropMarker: 'Провал скорости', speedScheduleTitle: 'Расписание скорости', speedScheduleEnabled: 'Автоматически повторять, пока приложение открыто', speedScheduleInterval: 'Интервал', speedScheduleStatusOff: 'Расписание выключено.', speedScheduleStatusOn: 'Следующая проверка: {time}.', speedTimeOfDay: 'Скорость по времени суток', speedTimeOfDayEmpty: 'Добавьте несколько измерений в разное время суток.', speedEventsChart: 'История запусков за сутки', speedCustomServerCompareDisabled: 'Сравнение каталоговых серверов недоступно при выбранном своём сервере.', speedFamilyCompareSource: 'Сравнение IPv4/IPv6 невозможно при привязке к одному исходному IP; выберите «Авто».', speedBudgetRunPartial: 'Лимит трафика исчерпан после {count} из {total} проходов.', speedBudgetRunEmpty: 'Для оставшихся проходов не хватило общего лимита трафика.', speedNoServerAlternation: 'Для чередования доступен только один узел.', speedServerSummary: 'Сводка узлов с повторным измерением и 95% ДИ', speedServerAlternation: 'Узлы чередовались: {servers}.',
      speedIpFamilyLabel: 'IP-путь', speedIpFamilyAuto: 'Авто', speedIpFamilyV4: 'Только IPv4', speedIpFamilyV6: 'Только IPv6',
      speedStreamCountLabel: 'Потоки', speedStreamOne: '1 · один поток', speedStreamFour: '4 потока', speedStreamEight: '8 потоков',
      speedDataLimitLabel: 'Общий лимит данных на запуск', speedDataLimit25: '25 МБ · экономно', speedDataLimit100: '100 МБ · обычно', speedDataLimit360: '360 МБ · максимум',
      speedRepeatCountLabel: 'Повторы', speedRepeatOne: '1 проход', speedRepeatThree: '3 прохода · медиана и диапазон',
      speedCompareStreams: 'Сравнить 1 и 4 потока', speedCompareFamilies: 'Сравнить IPv4 и IPv6', speedCompareServers: 'Сравнить региональные узлы',
      speedComparisonTitle: 'Сравнение вариантов', speedComparisonEmpty: 'Сначала выберите доступные варианты и запустите сравнение.', speedComparisonError: 'Не удалось выполнить этот вариант: {error}', speedComparisonComplete: 'Сравнение завершено · {time}', speedRepeatComplete: 'Медиана {count} проходов · {time}', speedRepeatPartial: 'Медиана {count} из {total} проходов · {time}; часть попыток не удалась.', speedCompareNeedsServers: 'Для сравнения нужны минимум два узла из каталога. Обновите список и повторите.',
      speedComparisonVariant: 'Вариант', speedComparisonServer: 'Узел / маршрут', speedComparisonFamily: 'Семейство', speedComparisonStreams: 'Потоки', speedComparisonLatency: 'HTTP RTT', speedRange: 'Диапазон', speedComparisonRouteNote: 'Маршрут выбирает ОС и он может меняться вместе с сетью. Для сравнения потоков и IP-семейств используется тот же узел, если он доступен; сравнение региональных узлов меняет адрес назначения, но не принудительно выбирает маршрут.', speedFamilyCommonServer: 'Для IPv4 и IPv6 выбран один узел: {server}. Доступность проверяется в каждой измерительной сессии и учитывается в общем лимите.', speedFamilyCustomServer: 'Оба измерения используют указанный вами сервер; доступность отдельно для IPv4 и IPv6 проверяется при запуске.', speedFamilyDifferentServers: 'Общий узел не выбран; для каждого семейства автоматический режим отдельно выберет доступный сервер, поэтому сравнение включает разницу узлов.', speedComparisonTrafficBudget: 'Израсходовано измерительного трафика: {used} из {budget} МБ. Проверки узлов, калибровки, повторы и сравнения учтены в общем лимите.',
      speedClientContext: 'Устройство: {cores} потоков CPU; память {memory}; браузерная сеть {connection}; экономия данных: {saveData}; страница {visibility}; задержка JS-потока: {lag} мс; CPU процесса DNS Pulse: {cpu}%.',
      speedClientWarning: 'Фоновый трафик других приложений и общую загрузку системы браузер измерить не может. Сравнивайте тесты при близкой нагрузке; высокая задержка потока браузера может указывать на занятое устройство.', speedEventLoopLag: 'Высокая задержка JS-потока ({ms} мс) могла повлиять на график и тест.', pageVisible: 'видима', pageHidden: 'скрыта', pageHiddenDuring: 'была скрыта во время теста',
      speedDataRepeatNote: 'Лимит общий для всего запуска: калибровок, сравнений и повторов; фактический объём обычно ниже выбранного максимума.',
      speedSaveDataWarning: 'В браузере включена экономия трафика — рекомендуем выбрать лимит 25 МБ.',
      speedBusyDeviceWarning: 'Устройство сообщает мало CPU/памяти; результат может ограничиваться нагрузкой самого устройства.',
      speedLiveTitle: 'Ход измерения скорости', speedLiveCurrent: 'Сейчас', speedLiveStart: 'Начало', speedLiveFinal: 'Итог', speedLiveChart: 'График текущей скорости', speedLiveWaiting: 'Ожидаем первые данные…', speedLiveDownload: 'Загрузка', speedLiveUpload: 'Отдача', speedLiveSelecting: 'Проверяем тестовые узлы…', speedLiveComparingCandidates: 'Калибруем кандидата', speedLiveCandidateProgress: 'Кандидат {index} из {total}: {server}', speedLiveLatency: 'Измеряем HTTP-отклик…', speedLiveCalibration: 'Калибруем каналы…', speedLiveDownloading: 'Измеряем загрузку…', speedLiveUploading: 'Измеряем отдачу…', speedLiveFallback: 'Переходим к резервному узлу…', speedLiveComplete: 'Тест завершён.', speedLiveElapsed: 'Время измерения: {seconds} с',
      profilesTitle: 'Сохранённые профили DNS', profilesDescription: 'Сохраняются выбранные DNS-адреса и режим автопроверки. Экспортируйте JSON для переноса списка на другое устройство.', profileName: 'Название профиля', profileNamePlaceholder: 'Например: Домашняя сеть', saveProfile: 'Сохранить профиль', exportProfiles: 'Экспорт JSON', importProfiles: 'Импорт JSON', noProfiles: 'Профилей пока нет.', loadProfile: 'Применить', deleteProfile: 'Удалить', profileSaved: 'Профиль сохранён.', profileLoaded: 'Профиль применён.', profileDeleted: 'Профиль удалён.', profileImportSuccess: 'Импортировано профилей: {count}.', profileExportEmpty: 'Нет профилей для экспорта.', profileInvalid: 'Файл не похож на профиль DNS Pulse или содержит некорректные данные.', profileTooLarge: 'Размер JSON-файла превышает 200 КБ.', profileStorageError: 'Не удалось сохранить данные в локальном хранилище.', profileServersRequired: 'Выберите хотя бы один DNS-сервер перед сохранением профиля.',
      monitorTitle: 'Фоновый мониторинг и уведомления', monitorDescription: 'Пока DNS Pulse открыт, приложение повторяет проверки по расписанию и уведомляет при переходе через порог задержки или доступности.', monitorEnabled: 'Включить мониторинг', monitorInterval: 'Интервал проверок', monitorLatencyLimit: 'Порог DNS RTT p50, мс', monitorAvailabilityLimit: 'Минимум ответивших DNS-серверов, %', monitorNotifyPermission: 'Разрешить уведомления', monitorStatusOff: 'Мониторинг выключен.', monitorStatusOn: 'Мониторинг активен · {interval}.', monitorPermissionGranted: 'Уведомления разрешены.', monitorPermissionDenied: 'Уведомления запрещены браузером; измените разрешение в настройках.', monitorPermissionDefault: 'Разрешение запрашивается только после нажатия кнопки.', monitorUnsupported: 'Этот браузер не поддерживает системные уведомления.', monitorAlertTitle: 'DNS Pulse: проблема DNS', monitorAlertAvailability: 'Успешный DNS-ответ получили от {responded} из {total} серверов ({percent}%).', monitorAlertLatency: 'DNS RTT p50 выше порога: {latency} мс.', monitorRecovered: 'Показатели DNS вернулись в заданные пределы.',
      reportTitle: 'Предпросмотр отчёта поддержки', reportDescription: 'Сначала запустите диагностику. В окне предпросмотра можно включить публичный IP, DNS-адреса и домен по отдельности; по умолчанию чувствительные поля скрыты.', openReport: 'Запустить диагностику и открыть предпросмотр', reportPrivacy: 'Отчёт не отправляется автоматически. Проверьте его и удалите нежелательные сведения перед передачей.',
      actionFailed: 'Не удалось выполнить запрос.', requestTimeout: 'Превышено время ожидания ответа.', copyForSupport: 'Предпросмотр отчёта для поддержки',
    },
    en: {
      suiteTitle: 'Additional tools',
      suiteDescription: 'Run history, secure DNS, IPv4/IPv6, monitoring, and a support report preview.',
      tabHistory: 'History', tabSecure: 'DoH / DoT', tabDomain: 'Domain Lab', tabFamilies: 'IPv4 / IPv6', tabTrace: 'Route trace', tabPing: 'Ping Lab', tabSpeed: 'Speed test', tabProfiles: 'Profiles', tabMonitor: 'Monitor', tabReport: 'Support report',
      historyTitle: 'Run history', historyDescription: 'Local DNS and speed-test history. It stays in this browser on this device.', clearHistory: 'Clear history',
      historyRuns: 'DNS runs', historyAvailability: 'DNS availability', historyLatency: 'Median DNS RTT', speedLatency: 'Latency',
      dnsLatencyChart: 'DNS RTT by run', dnsAvailabilityChart: 'DNS replies and NOERROR', speedChart: 'Internet speed tests',
      dnsP50Series: 'p50', dnsP95Series: 'p95', dnsReplySeries: 'replied', dnsOkSeries: 'NOERROR', downloadSeries: 'Download', uploadSeries: 'Upload',
      historyEmpty: 'History appears after a DNS test completes.', speedHistoryEmpty: 'Run a speed test to build this chart.',
      dnsHistoryHeading: 'DNS tests', speedHistoryHeading: 'Speed tests', speedHistoryMeta: 'Path · streams · passes · limit/pass', speedTraffic: 'Traffic', timeColumn: 'Time', respondersColumn: 'DNS replies', successColumn: 'NOERROR', p50Column: 'p50', p95Column: 'p95', durationColumn: 'Duration', downloadColumn: 'Download', uploadColumn: 'Upload',
      historyClearConfirm: 'Delete saved DNS and speed history?', historyCleared: 'History cleared.',
      secureTitle: 'DoH and DoT checks', secureDescription: 'Requests run from the computer hosting DNS Pulse. DoH/DoT encrypt DNS queries and can help with DNS filtering when the resolver itself is reachable. They are not a VPN and cannot guarantee bypassing DPI, IP blocks, or endpoint blocks; the check reports reachability from your network.',
      secureDomain: 'Query domain', secureRecordType: 'Record type', secureProviders: 'DNS providers', secureRun: 'Test DoH / DoT', secureInitial: 'Select providers and start the check.', secureLoading: 'Checking HTTPS, TLS certificates, and DNS replies…', secureTruncated: 'truncated DNS response',
      providerColumn: 'Provider', dohColumn: 'DoH', dohCertColumn: 'DoH certificate', dotColumn: 'DoT', dotCertColumn: 'DoT certificate', notSupported: 'Not listed as supported', notChecked: 'Not tested',
      certValid: 'Certificate valid', certInvalid: 'Certificate invalid', certExpires: 'until {date} · {days} days left', certExpired: 'certificate expired', certUnknown: 'Expiry date unavailable', certChainTrusted: 'Chain trusted', certChainUntrusted: 'Chain not trusted', certSan: 'SAN', certIssuer: 'Issuer', certSubject: 'Subject', certHostMatch: 'Hostname matches', certHostMismatch: 'Hostname mismatch', certFingerprint: 'SHA-256 fingerprint', certNoSans: 'No SAN listed',
      dnssecTitle: 'DNSSEC check for a domain', dnssecDescription: 'Queries the domain through Cloudflare DoH with DNSSEC enabled and compares signed and known-bogus control names. This checks resolver validation; it is not a full DNS-zone audit.', dnssecRun: 'Check DNSSEC', dnssecLoading: 'Checking the domain and control records…', dnssecInitial: 'DNSSEC has not been checked yet.', dnssecResolverValidates: 'Control checks indicate that the resolver validates DNSSEC.', dnssecResolverNotValidated: 'Control checks did not confirm DNSSEC validation.', dnssecSelectedDomain: 'Selected domain', dnssecSignedControl: 'Signed control', dnssecBogusControl: 'Bogus control', dnssecAdFlag: 'AD flag', dnssecRejected: 'Rejected by resolver', dnssecNotRejected: 'Not rejected or no reply', dnssecRcode: 'Response: {rcode}', yes: 'yes', no: 'no',
      domainLabTitle: 'Domain diagnostics lab', domainLabDescription: 'Checks delegation and DNSSEC, ECS privacy, DoQ/HTTP/3, bootstrap, NAT64, resolver differences, authoritative NS consistency, wildcard/CNAME, negative caching, and email DNS records. Results are diagnostic hints, not a security certificate. The queried domain and randomized probe names are sent to Cloudflare DoH; public-view comparison also contacts Google. Delegation tracing directly queries DNS servers, and system-resolver probes run from this computer.', domainLabDomain: 'Domain', domainLabSelector: 'DKIM selector', domainLabBootstrap: 'DoH/DoT hostname', domainLabDoqHost: 'DoQ server', domainLabRun: 'Run domain audit', domainLabLoading: 'Tracing DNS delegation and related records…', domainLabInitial: 'Enter a domain and run the audit.', domainLabDelegation: 'Delegation chain', domainLabDnssecChain: 'DNSSEC chain', domainLabEcs: 'ECS check', domainLabQuic: 'DoQ / DoH HTTP/3', domainLabBootstrapCard: 'Bootstrap hostname', domainLabNat64: 'DNS64 / NAT64', domainLabSplit: 'Split-horizon', domainLabGeo: 'Geo-sensitive answers', domainLabAuthoritative: 'NS consistency / lame delegation', domainLabWildcard: 'Wildcard / synthetic DNS', domainLabCname: 'CNAME chain', domainLabNegative: 'Negative cache / serve-stale', domainLabMail: 'Email records and DANE', domainLabFailoverTitle: 'DNS failover simulation', domainLabResolvers: 'DNS resolvers in order (comma-separated IPs)', domainLabFailoverRun: 'Test resolver order', domainLabFailoverInitial: 'This simulation sends queries in order; it never changes OS DNS settings.', domainLabAxfrTitle: 'Zone AXFR check', domainLabAxfrWarning: 'Run only for a zone you control. One bounded DNS zone-transfer request is sent to one authoritative NS.', domainLabAxfrConfirm: 'I control this zone and authorize the AXFR check', domainLabAxfrRun: 'Check AXFR', domainLabAxfrDenied: 'No zone transfer was observed (or the server was unavailable).', domainLabAxfrAllowed: 'AXFR is allowed: the zone returned records.', domainLabEnvironmentTitle: 'Local DNS / VPN audit', domainLabEnvironmentRun: 'Inspect local configuration', domainLabWatchTitle: 'DNS change monitor', domainLabWatchEnable: 'Watch while the app is open', domainLabWatchInterval: 'Snapshot interval', domainLabWatchStatusOff: 'Monitoring is off.', domainLabWatchStatusOn: 'Next check: {time}.', domainLabWatchNow: 'Take DNS snapshot', domainLabWatchExport: 'Export raw change log', domainLabWatchNoEvents: 'No DNS changes recorded yet.', domainLabWatchEvent: 'DNS change', domainLabExportPackage: 'Download anonymized JSON bundle', domainLabExported: 'An anonymized diagnostic bundle is ready.', domainLabSensitiveNote: 'The anonymized JSON bundle hides domains, IP addresses, and local interfaces and is never uploaded automatically. The separate change-log export contains the original domains and DNS records.', domainLabNoResult: 'No data', domainLabResponse: 'response', domainLabAvailable: 'reachable', domainLabUnavailable: 'unreachable', domainLabPotential: 'possible', domainLabYes: 'yes', domainLabNo: 'no', domainLabUnsupported: 'not supported on this system', domainLabUnknown: 'unknown', domainLabRecordType: 'Record type for the chain probe', domainLabLanResolvers: 'LAN DNS IPs (optional, up to 4)', domainLabVpnResolvers: 'VPN DNS IPs (optional, up to 4)', domainLabFailoverDescription: 'Enter resolvers in preference order. Put an unreachable address first to exercise recovery.', domainLabAxfrZone: 'Zone you control', domainLabEnvironmentDescription: 'Shows OS DNS, active routes, and detected VPN interfaces. A web page cannot read browser Secure DNS settings.', domainLabWatchDescription: 'While DNS Pulse is open, compares A/AAAA/MX/NS/CAA and reports changes. TTL drift is ignored.', domainLabWatchNotifications: 'Allow notifications', domainLabWatchSnapshotting: 'Taking a DNS snapshot…', domainLabWatchBaseline: 'Baseline DNS snapshot saved.', domainLabWatchUnchanged: 'No DNS changes detected.', domainLabWatchChanged: 'Changes detected in {count} record types.', domainLabWatchStatusError: 'Could not take DNS snapshot: {error}', domainLabWatchPermissionGranted: 'Notifications are allowed.', domainLabWatchPermissionDenied: 'Notifications are blocked in browser settings.', domainLabWatchPermissionDefault: 'Permission is requested only after clicking the button.', domainLabWatchPermissionUnsupported: 'This browser does not support system notifications.', domainLabFailoverLoading: 'Testing resolvers in order…', domainLabFailoverRecovery: 'Recovered through {resolver} in {time} ms.', domainLabFailoverNone: 'No resolver returned a valid response.', domainLabAxfrLoading: 'Sending one bounded AXFR request to one authoritative server…', domainLabAxfrNeedsConsent: 'Confirm that you control the zone before the test.', domainLabEnvironmentLoading: 'Inspecting the local DNS and VPN profile…', domainLabEnvironmentError: 'Could not read the local DNS profile: {error}', domainLabDnssecAt: 'Failure point: {zone}', domainLabRoot: 'Root servers', domainLabRecursive: 'Recursive DoH', domainLabAnswer: 'Authoritative answer', domainLabSource: 'Source', domainLabStatus: 'Status', domainLabNote: 'Note', domainLabNoAddresses: 'No IP addresses were resolved', domainLabNoChanges: 'No DNS events yet.', domainLabAdded: 'Added', domainLabRemoved: 'Removed', domainLabAnonymized: 'anonymized', domainLabRecords: 'records', domainLabRecoveryTime: 'Recovery time', domainLabBytes: 'bytes', domainLabDnssecValidated: 'chain confirmed', domainLabDnssecUnsigned: 'unsigned delegation', domainLabDnssecIssue: 'could not confirm', domainLabNoDnssecResult: 'DNSSEC chain data is unavailable.', domainLabCertificateDetails: 'Certificate chain', domainLabChainTruncated: 'The root, an initial sample, and the target zone are shown; some intermediate DNS labels are skipped, so the full chain is not confirmed.', domainLabResolver: 'Resolver', domainLabSystemResolver: 'System resolver', domainLabConfiguredResolver: 'Configured resolver', domainLabLanResolver: 'LAN resolver', domainLabVpnResolver: 'VPN resolver', domainLabCloudflare: 'Cloudflare DoH', domainLabGoogle: 'Google DoH', domainLabNonPublicAnswers: 'Non-public IP answers detected', domainLabSystemDns: 'System DNS', domainLabLocalAddress: 'Local IP', domainLabNsResult: 'NS result', domainLabRcodeError: 'RCODE / error', domainLabRtt: 'RTT', domainLabOwner: 'Record name', domainLabParentDelegation: 'Zone delegation', domainLabAuthoritativeZone: 'Authoritative zone', domainLabTld: 'Top-level domain', domainLabSynthesis: 'AAAA synthesis', domainLabActiveInterface: 'Active interface', domainLabRouteKinds: 'Route kinds', domainLabVpnInterfaces: 'VPN interfaces', domainLabVpnActive: 'VPN route active', domainLabUpstream: 'Detected upstream', domainLabResolverLimit: 'Check the resolver count: up to four LAN/VPN entries or eight failover entries.',
      familyTitle: 'Separate IPv4 and IPv6 tests', familyDescription: 'Checks access to DNS resolvers separately over IPv4 and IPv6. Each path sends A and AAAA queries: the answer type is independent of the IP family used to reach the resolver.', familyRun: 'Compare IPv4 / IPv6 and A / AAAA', familyLoading: 'Checking resolver addresses and records…', familyInitial: 'Run the comparison to see A and AAAA answers for each IP path.', familyV4Title: 'DNS resolver path over IPv4', familyV6Title: 'DNS resolver path over IPv6', resolverColumn: 'DNS resolver', aRecordsColumn: 'A · IPv4 records', aaaaRecordsColumn: 'AAAA · IPv6 records', noFamilyServers: 'No selected addresses for this IP family.', noRecords: 'NOERROR · no records', noDnsReply: 'No DNS reply',
      traceTitle: 'Route trace to a resolver', traceDescription: 'Shows network hops on the path to the selected DNS resolver. Asterisks mean a hop did not answer a trace probe; they do not prove DNS traffic is lost.', traceTarget: 'DNS resolver', traceRun: 'Trace route', traceLoading: 'Tracing route…', traceInitial: 'Choose an address and start the trace.', traceUnavailable: 'Traceroute utility is unavailable.', traceResolveFailed: 'Could not resolve the target hostname to an IP address.', traceResolved: 'Resolved target IP: {address}',
      pingLabTitle: 'Continuous Ping Lab', pingLabDescription: 'Runs ICMP and TCP-connect checks to ports 53, 853, and 443 in parallel, with packet-loss and spike timelines. Ping is not a DNS query: a silent host or hop does not prove DNS traffic is lost.', pingTargets: 'Targets (up to four)', pingDuration: 'Duration', pingFamily: 'IP path', pingFamilyCompare: 'Compare IPv4 / IPv6', pingPacketSize: 'ICMP payload size, bytes', pingSource: 'Interface / VPN (source IP)', pingNoSource: 'OS automatic route', pingDontFragment: 'Set IPv4 don’t-fragment', pingCheckRateLimit: 'Compare fast and spaced ICMP intervals', pingCheckMtu: 'Estimate MTU with DF probes', pingIncludeTrace: 'Include route trace', pingRun: 'Run Ping Lab', pingStop: 'Stop', pingLoadingTargets: 'Loading gateway, system DNS, and reference targets…', pingNoTargets: 'No targets are available. Add a DNS node or refresh the list.', pingRunning: 'Ping running · {elapsed} s · {samples} samples received', pingComplete: 'Complete · {time} · {duration} s', pingChartTitle: 'ICMP RTT over time', pingResultsTitle: 'ICMP / TCP summary', pingLoss: 'Loss', pingJitter: 'Jitter / spread', pingLossStreak: 'max streak: {count}', speedPingMinMax: 'min–max {min}–{max} ms', pingPorts: 'TCP connect · 53 / 853 / 443', pingConnected: 'connected', pingRefused: 'refused / unavailable', pingMtu: 'MTU estimate', pingMtuInconclusive: 'MTU could not be estimated; ICMP filtering is also possible', pingDfUnsupported: 'The OS cannot guarantee do-not-fragment for this probe.', pingRateLimit: 'Possible ICMP rate limiting', pingRateLimitNo: 'No clear rate limiting detected', pingRateLimitInconclusive: 'Interval comparison was inconclusive', pingRateLimitSamples: 'fast {fast} · spaced {spaced}', pingRouteChanged: 'The route changed during the measurement — repeat on a stable network.', pingRouteNetwork: 'Network route', pingRouteStable: 'No route change was detected.', pingTraceCaveat: 'An intermediate hop may not answer traceroute; that does not indicate DNS loss.', pingAlertsTitle: 'Threshold alerts and events', pingAlertP95: 'P95 RTT, ms', pingAlertLoss: 'Loss, %', pingPermission: 'Allow notifications', pingExportEvents: 'Export events CSV', pingEventsEmpty: 'No events yet.', pingAlertHigh: 'Threshold exceeded', pingAlertRecovered: 'Metrics returned within thresholds', pingEventTime: 'Time', pingEventTarget: 'Target', pingEventType: 'Event', pingEventValue: 'Metric', pingRefreshTargets: 'Refresh targets',
      speedTitle: 'Internet speed test', speedSettingsTitle: 'Speed test settings', speedSettingsDescription: 'Advanced options, run history, and comparisons. The GO button uses these settings too.', speedLoading: 'Checking nodes, calibrating reachable targets, and recording a live graph. Duration depends on mode, network, and the shared traffic budget…', speedInitial: 'No speed test has run yet.', speedPing: 'ICMP ping', speedPingNoReply: 'No ICMP reply; the server may block ping.', speedLatency: 'HTTP TTFB', speedLatencyUnderDownload: 'under download load', speedLatencyUnderUpload: 'under upload load', speedLatencyAfter: 'after test', speedRepeatRange: 'Repeat range', speedDownload: 'Download speed', speedUpload: 'Upload speed', speedMbit: 'Mbps', speedFailure: 'Measurement failed: {error}', speedPartialTransfer: 'Some streams did not finish; speed uses the successful transfers.', speedTestComplete: 'Measurement complete · {time}', speedServer: 'Test server', speedServerDetails: 'Operator: {sponsor} · HTTP TTFB {latency} ms', speedServerCommunity: 'Selected by brief response-time and throughput checks.', speedServerManual: 'Manually selected; availability was checked before the test.', speedServerDistance: 'Approximate distance uses the server’s published location.', speedServerFallback: 'Cloudflare fallback with automatic network routing.', speedServerCustom: 'User-supplied server; its operator receives the test traffic.', speedTestNote: 'Quick, standard, and accurate modes change calibration duration and sample count. The selected shared budget caps the whole launch, including calibration, repeats, and comparisons. TCP/TLS/HTTP timings and ICMP are distinct metrics. The test server receives measurement traffic and random upload data; the OS chooses the route unless a source IP is bound.', speedData: 'Transferred {bytes} · streams {completed}/{streams}',
      speedModeLabel: 'Accuracy mode', speedModeQuick: 'Quick', speedModeStandard: 'Standard', speedModeAccurate: 'Accurate', speedEstimate: 'Estimate: up to {traffic} MB · about {duration} s; actual time depends on the network.', speedFullDuplex: 'Download and upload simultaneously (full duplex)', speedSourceLabel: 'Interface / VPN', speedSourceAuto: 'OS route (automatic)', speedCustomServer: 'Custom LibreSpeed-compatible HTTPS server', speedCustomServerPlaceholder: 'https://speed.example.net/', speedCustomServerHint: 'Uses standard backend/garbage.php, empty.php, and getIP.php endpoints; the operator receives test traffic.', speedCustomRequiresHttps: 'Enter a valid HTTPS URL without a username or password.', speedConnectionTimings: 'DNS {dns} · TCP {tcp} · TLS {tls} · HTTP TTFB {ttfb} ms', speedNoStageTiming: 'n/a', speedBufferbloat: 'ICMP P95 increase under load', speedBufferbloatUnavailable: 'ICMP under load is unavailable; bufferbloat estimate is incomplete.', speedQualityWarning: 'The measurement may be unreliable: {reasons}. Consider rerunning with a stable route, visible tab, and low device load.', speedRouteChanged: 'route changed', speedHighLoad: 'high CPU/JS load', speedHiddenDuring: 'tab was backgrounded', speedRepeatNow: 'Repeat test', speedCi95: '95% CI of mean', speedSpeedPercentiles: 'Sample speed P10 / P50 / P90', speedDrops: 'Drops below half of P50', speedSampleTimeline: 'time series', speedSampleCount: 'samples: {count}', speedDropMarker: 'Speed drop', speedScheduleTitle: 'Speed-test schedule', speedScheduleEnabled: 'Repeat automatically while the app is open', speedScheduleInterval: 'Interval', speedScheduleStatusOff: 'Schedule is off.', speedScheduleStatusOn: 'Next test: {time}.', speedTimeOfDay: 'Speed by time of day', speedTimeOfDayEmpty: 'Add a few measurements at different times of day.', speedEventsChart: 'Daily run history', speedCustomServerCompareDisabled: 'Catalog server comparison is unavailable while using a custom server.', speedFamilyCompareSource: 'IPv4/IPv6 comparison requires automatic source routing, not one bound IP.', speedBudgetRunPartial: 'The traffic budget was exhausted after {count} of {total} passes.', speedBudgetRunEmpty: 'The shared traffic budget could not cover the remaining passes.', speedNoServerAlternation: 'Only one test server is available to alternate.', speedServerSummary: 'Repeated server measurements and 95% confidence intervals', speedServerAlternation: 'Servers alternated: {servers}.',
      speedIpFamilyLabel: 'IP path', speedIpFamilyAuto: 'Auto', speedIpFamilyV4: 'IPv4 only', speedIpFamilyV6: 'IPv6 only',
      speedStreamCountLabel: 'Streams', speedStreamOne: '1 · single stream', speedStreamFour: '4 streams', speedStreamEight: '8 streams',
      speedDataLimitLabel: 'Shared launch data limit', speedDataLimit25: '25 MB · low data', speedDataLimit100: '100 MB · standard', speedDataLimit360: '360 MB · maximum',
      speedRepeatCountLabel: 'Repeats', speedRepeatOne: '1 pass', speedRepeatThree: '3 passes · median and range',
      speedCompareStreams: 'Compare 1 vs 4 streams', speedCompareFamilies: 'Compare IPv4 vs IPv6', speedCompareServers: 'Compare regional nodes',
      speedComparisonTitle: 'Variant comparison', speedComparisonEmpty: 'Choose available variants and start a comparison.', speedComparisonError: 'This variant failed: {error}', speedComparisonComplete: 'Comparison complete · {time}', speedRepeatComplete: 'Median of {count} passes · {time}', speedRepeatPartial: 'Median of {count} of {total} passes · {time}; some attempts failed.', speedCompareNeedsServers: 'At least two catalog test nodes are needed. Refresh the list and try again.',
      speedComparisonVariant: 'Variant', speedComparisonServer: 'Node / route', speedComparisonFamily: 'Family', speedComparisonStreams: 'Streams', speedComparisonLatency: 'HTTP RTT', speedRange: 'Range', speedComparisonRouteNote: 'The OS chooses the route and it may change with the network. Stream and IP-family comparisons keep the same node when reachable; regional-node comparison changes the destination, not the OS route selection.', speedFamilyCommonServer: 'The same node will be used for IPv4 and IPv6: {server}. Availability is checked in each measurement run and counted against the shared budget.', speedFamilyCustomServer: 'Both measurements will use your custom server; IPv4 and IPv6 availability is checked during each run.', speedFamilyDifferentServers: 'No common node was selected; automatic mode will choose a reachable server for each family, so the comparison also includes server differences.', speedComparisonTrafficBudget: 'Measurement traffic used: {used} of {budget} MB. Node probes, calibration, repeats, and comparisons are included in the shared limit.',
      speedClientContext: 'Device: {cores} CPU threads; memory {memory}; browser network {connection}; data saver: {saveData}; page {visibility}; JS event-loop delay: {lag} ms; DNS Pulse process CPU: {cpu}%.',
      speedClientWarning: 'The browser cannot measure other apps’ background traffic or total system load. Compare runs at similar load; high browser event-loop delay can mean the device is busy.', speedEventLoopLag: 'High JavaScript event-loop delay ({ms} ms) may have affected the chart and result.', pageVisible: 'visible', pageHidden: 'hidden', pageHiddenDuring: 'was hidden during the test',
      speedDataRepeatNote: 'The limit is shared across the launch, including calibration, comparisons, and repeats; actual traffic is usually lower.',
      speedSaveDataWarning: 'Browser data saver is enabled — a 25 MB limit is recommended.',
      speedBusyDeviceWarning: 'The device reports limited CPU/memory; device load may constrain the result.',
      speedLiveTitle: 'Live speed measurement', speedLiveCurrent: 'Now', speedLiveStart: 'Start', speedLiveFinal: 'Final', speedLiveChart: 'Live speed chart', speedLiveWaiting: 'Waiting for the first samples…', speedLiveDownload: 'Download', speedLiveUpload: 'Upload', speedLiveSelecting: 'Checking test nodes…', speedLiveComparingCandidates: 'Calibrating candidate', speedLiveCandidateProgress: 'Candidate {index} of {total}: {server}', speedLiveLatency: 'Measuring HTTP response time…', speedLiveCalibration: 'Calibrating transfer rates…', speedLiveDownloading: 'Measuring download…', speedLiveUploading: 'Measuring upload…', speedLiveFallback: 'Trying the fallback endpoint…', speedLiveComplete: 'Test complete.', speedLiveElapsed: 'Measurement time: {seconds} s',
      profilesTitle: 'Saved DNS profiles', profilesDescription: 'Saves selected DNS addresses and the automatic-check preference. Export JSON to move the list to another device.', profileName: 'Profile name', profileNamePlaceholder: 'For example: Home network', saveProfile: 'Save profile', exportProfiles: 'Export JSON', importProfiles: 'Import JSON', noProfiles: 'No saved profiles yet.', loadProfile: 'Apply', deleteProfile: 'Delete', profileSaved: 'Profile saved.', profileLoaded: 'Profile applied.', profileDeleted: 'Profile deleted.', profileImportSuccess: 'Imported profiles: {count}.', profileExportEmpty: 'There are no profiles to export.', profileInvalid: 'This file is not a DNS Pulse profile or contains invalid data.', profileTooLarge: 'The JSON file exceeds 200 KB.', profileStorageError: 'Could not save data to local storage.', profileServersRequired: 'Select at least one DNS server before saving a profile.',
      monitorTitle: 'Background monitoring and alerts', monitorDescription: 'While DNS Pulse is open, scheduled checks continue and notify you when latency or availability crosses a threshold.', monitorEnabled: 'Enable monitoring', monitorInterval: 'Check interval', monitorLatencyLimit: 'DNS RTT p50 threshold, ms', monitorAvailabilityLimit: 'Minimum responding DNS servers, %', monitorNotifyPermission: 'Allow notifications', monitorStatusOff: 'Monitoring is off.', monitorStatusOn: 'Monitoring is active · {interval}.', monitorPermissionGranted: 'Notifications are allowed.', monitorPermissionDenied: 'Notifications are blocked by the browser; change permission in settings.', monitorPermissionDefault: 'Permission is requested only after clicking the button.', monitorUnsupported: 'This browser does not support system notifications.', monitorAlertTitle: 'DNS Pulse: DNS issue', monitorAlertAvailability: '{responded} of {total} DNS servers returned a valid response ({percent}%).', monitorAlertLatency: 'DNS RTT p50 is above the threshold: {latency} ms.', monitorRecovered: 'DNS metrics returned within the configured thresholds.',
      reportTitle: 'Support report preview', reportDescription: 'Run diagnostics first. In the preview you can include the public IP, DNS addresses, and queried domain separately; sensitive fields are off by default.', openReport: 'Run diagnostics and open preview', reportPrivacy: 'The report is not sent automatically. Review it and remove anything you do not want to share.',
      actionFailed: 'The request failed.', requestTimeout: 'The request timed out.', copyForSupport: 'Support report preview',
    },
  };

  const root = document.createElement('section');
  root.id = 'advancedTools';
  root.className = 'advanced-suite panel';
  const $ = (selector, parent = root) => parent.querySelector(selector);
  const $$ = (selector, parent = root) => [...parent.querySelectorAll(selector)];
  const h = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
  const tr = (key, values = {}) => {
    const language = app.getLanguage() === 'en' ? 'en' : 'ru';
    const localTemplate = TEXT[language]?.[key] ?? TEXT.ru[key];
    if (localTemplate !== undefined) {
      return String(localTemplate).replace(/\{([a-zA-Z0-9_]+)\}/g, (_, name) => String(values[name] ?? ''));
    }
    return app.t?.(key, values) ?? key;
  };
  const locale = () => (app.getLanguage() === 'en' ? 'en-US' : 'ru-RU');
  const number = (value, digits = 1) => Number.isFinite(Number(value))
    ? Number(value).toLocaleString(locale(), { maximumFractionDigits: digits, minimumFractionDigits: 0 })
    : '—';
  const formatBytes = (value) => {
    const bytes = Number(value);
    if (!Number.isFinite(bytes) || bytes < 0) return '—';
    if (bytes >= 1_000_000) return `${number(bytes / 1_000_000, 1)} MB`;
    if (bytes >= 1000) return `${number(bytes / 1000, 0)} kB`;
    return `${number(bytes, 0)} B`;
  };
  const formatSpeedRange = (range) => range && Number.isFinite(range.min) && Number.isFinite(range.max)
    ? `${tr('speedRepeatRange')}: ${number(range.min)}–${number(range.max)} ${tr('speedMbit')}`
    : '';
  const dateTime = (value) => {
    const date = new Date(value);
    return Number.isFinite(date.getTime())
      ? new Intl.DateTimeFormat(locale(), { dateStyle: 'short', timeStyle: 'short' }).format(date)
      : '—';
  };
  const shortTime = (value) => {
    const date = new Date(value);
    return Number.isFinite(date.getTime())
      ? new Intl.DateTimeFormat(locale(), { hour: '2-digit', minute: '2-digit' }).format(date)
      : '—';
  };
  const median = (values) => {
    const sorted = values.filter(Number.isFinite).slice().sort((a, b) => a - b);
    if (!sorted.length) return null;
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  };
  const percentile = (values, p) => {
    const sorted = values.filter(Number.isFinite).slice().sort((a, b) => a - b);
    if (!sorted.length) return null;
    const rank = (Math.max(0, Math.min(100, p)) / 100) * (sorted.length - 1);
    const lower = Math.floor(rank);
    const upper = Math.ceil(rank);
    return sorted[lower] + (sorted[upper] - sorted[lower]) * (rank - lower);
  };
  const state = {
    activeTab: 'history',
    history: { runs: [], speedTests: [] },
    profiles: [],
    monitor: {
      enabled: false,
      intervalSeconds: 60,
      latencyThresholdMs: 150,
      minimumAvailability: 80,
      previousAutoRun: null,
      previousInterval: null,
      alertActive: false,
    },
    secureProviderIds: new Set(['cloudflare', 'google', 'quad9', 'controld-uncensored']),
    secureResult: null,
    dnssecResult: null,
    familyResult: null,
    routeResult: null,
    domainTools: {
      form: { domain: '', recordType: 'A', dkimSelector: 'default', bootstrapHostname: 'cloudflare-dns.com', doqHost: '1.1.1.1', lanResolvers: '', vpnResolvers: '', failoverResolvers: '8.8.8.8, 1.1.1.1', failoverRecordType: 'A', axfrDomain: '' },
      audit: null,
      environment: null,
      failover: null,
      axfr: null,
      snapshot: null,
      watch: { enabled: false, intervalMinutes: 60, domain: '', previousSnapshot: null, events: [], nextAt: null, running: false, lastStatusKey: null, lastStatusValues: {}, lastStatusError: false },
    },
    pingLab: {
      catalog: [],
      targets: [],
      samples: {},
      results: [],
      events: [],
      durationSec: 30,
      family: 'auto',
      packetSize: 56,
      sourceAddress: '',
      dontFragment: false,
      includeRateLimit: false,
      includeMtuSweep: false,
      includeTrace: false,
      alertP95Ms: 150,
      alertLossPercent: 10,
      alertStates: {},
      running: false,
      controller: null,
      startedAt: null,
    },
    speedResult: null,
    speedLive: null,
    speedTestRunning: false,
    selectedSpeedServerId: 'auto',
    speedIpFamily: 'auto',
    speedStreamCount: 4,
    speedDataLimitMb: 100,
    speedRepeatCount: 1,
    speedMode: 'standard',
    speedFullDuplex: false,
    speedSourceAddress: '',
    speedCustomServerUrl: '',
    speedSchedule: { enabled: false, intervalHours: 3, nextAt: null },
    localAddresses: [],
    speedServersFamily: 'auto',
    speedComparison: null,
    speedServers: [],
    speedServersLoading: false,
    speedServersLoadingFamily: null,
    speedServersPromise: null,
    speedServersCheckedAt: null,
    speedServersError: false,
    speedServerRequestId: 0,
    pendingReportPreview: false,
    lastRunSummary: null,
  };
  let speedScheduleTimer = null;
  let domainWatchTimer = null;

  function readStorage(key, fallback) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || 'null');
      return value ?? fallback;
    } catch {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  function loadPersistentState() {
    const history = readStorage(STORAGE.history, {});
    state.history = {
      runs: Array.isArray(history?.runs) ? history.runs.filter((run) => run && typeof run.checkedAt === 'string').slice(0, HISTORY_LIMIT) : [],
      speedTests: Array.isArray(history?.speedTests) ? history.speedTests.filter((run) => run && typeof run.checkedAt === 'string').slice(0, SPEED_HISTORY_LIMIT) : [],
    };
    const rawProfiles = readStorage(STORAGE.profiles, []);
    state.profiles = Array.isArray(rawProfiles)
      ? rawProfiles.map((profile) => normalizeProfile(profile)).filter(Boolean).slice(0, PROFILE_LIMIT)
      : [];
    const savedSpeedServerId = readStorage(STORAGE.speedServer, 'auto');
    state.selectedSpeedServerId = typeof savedSpeedServerId === 'string' && savedSpeedServerId.length <= 64
      ? (savedSpeedServerId || 'auto')
      : 'auto';
    const savedSpeedOptions = readStorage(STORAGE.speedOptions, {});
    const preferDataSaver = typeof navigator !== 'undefined' && Boolean(navigator.connection?.saveData);
    state.speedIpFamily = ['auto', '4', '6'].includes(String(savedSpeedOptions?.ipFamily)) ? String(savedSpeedOptions.ipFamily) : 'auto';
    state.speedStreamCount = [1, 4, 8].includes(Number(savedSpeedOptions?.streamCount)) ? Number(savedSpeedOptions.streamCount) : 4;
    state.speedDataLimitMb = [25, 100, 360].includes(Number(savedSpeedOptions?.maxDataMb))
      ? Number(savedSpeedOptions.maxDataMb)
      : (preferDataSaver ? 25 : 100);
    state.speedRepeatCount = [1, 3].includes(Number(savedSpeedOptions?.repeatCount)) ? Number(savedSpeedOptions.repeatCount) : 1;
    state.speedMode = ['quick', 'standard', 'accurate'].includes(savedSpeedOptions?.speedMode) ? savedSpeedOptions.speedMode : 'standard';
    state.speedFullDuplex = Boolean(savedSpeedOptions?.fullDuplex);
    state.speedSourceAddress = typeof savedSpeedOptions?.sourceAddress === 'string' ? savedSpeedOptions.sourceAddress.slice(0, 80) : '';
    state.speedCustomServerUrl = typeof savedSpeedOptions?.customServerUrl === 'string' ? savedSpeedOptions.customServerUrl.slice(0, 512) : '';
    const pingSaved = readStorage(STORAGE.pingLab, null);
    if (pingSaved && typeof pingSaved === 'object') {
      state.pingLab.targets = Array.isArray(pingSaved.targets) ? pingSaved.targets.filter((address) => typeof address === 'string').slice(0, 4) : [];
      state.pingLab.events = Array.isArray(pingSaved.events)
        ? pingSaved.events.filter((event) => event && typeof event.timestamp === 'string').slice(-500)
        : [];
      state.pingLab.durationSec = [30, 60, 120].includes(Number(pingSaved.durationSec)) ? Number(pingSaved.durationSec) : 30;
      state.pingLab.family = ['auto', '4', '6', 'compare'].includes(String(pingSaved.family)) ? String(pingSaved.family) : 'auto';
      state.pingLab.packetSize = clamp(Number(pingSaved.packetSize), 32, 1472, 56);
      state.pingLab.sourceAddress = typeof pingSaved.sourceAddress === 'string' ? pingSaved.sourceAddress.slice(0, 80) : '';
      state.pingLab.dontFragment = Boolean(pingSaved.dontFragment);
      state.pingLab.includeRateLimit = Boolean(pingSaved.includeRateLimit);
      state.pingLab.includeMtuSweep = Boolean(pingSaved.includeMtuSweep);
      state.pingLab.includeTrace = Boolean(pingSaved.includeTrace);
      state.pingLab.alertP95Ms = clamp(Number(pingSaved.alertP95Ms), 0, 60_000, 150);
      state.pingLab.alertLossPercent = clamp(Number(pingSaved.alertLossPercent), 0, 100, 10);
    }
    const savedSchedule = readStorage(STORAGE.speedSchedule, null);
    if (savedSchedule && typeof savedSchedule === 'object') {
      state.speedSchedule = {
        enabled: Boolean(savedSchedule.enabled),
        intervalHours: [1, 3, 6, 12].includes(Number(savedSchedule.intervalHours)) ? Number(savedSchedule.intervalHours) : 3,
        nextAt: Number.isFinite(savedSchedule.nextAt) ? savedSchedule.nextAt : null,
      };
    }
    const monitor = readStorage(STORAGE.monitor, null);
    if (monitor && typeof monitor === 'object') {
      state.monitor = {
        ...state.monitor,
        enabled: Boolean(monitor.enabled),
        intervalSeconds: [30, 60, 120, 300].includes(Number(monitor.intervalSeconds)) ? Number(monitor.intervalSeconds) : 60,
        latencyThresholdMs: clamp(Number(monitor.latencyThresholdMs), 0, 60_000, 150),
        minimumAvailability: clamp(Number(monitor.minimumAvailability), 0, 100, 80),
        previousAutoRun: typeof monitor.previousAutoRun === 'boolean' ? monitor.previousAutoRun : null,
        previousInterval: [30, 60, 120, 300].includes(Number(monitor.previousInterval)) ? Number(monitor.previousInterval) : null,
        alertActive: false,
      };
    }
    const domainWatch = readStorage(STORAGE.domainWatch, null);
    if (domainWatch && typeof domainWatch === 'object') {
      state.domainTools.watch = {
        ...state.domainTools.watch,
        enabled: Boolean(domainWatch.enabled),
        intervalMinutes: [5, 15, 60, 360].includes(Number(domainWatch.intervalMinutes)) ? Number(domainWatch.intervalMinutes) : 60,
        domain: typeof domainWatch.domain === 'string' ? domainWatch.domain.slice(0, 253) : '',
        previousSnapshot: domainWatch.previousSnapshot && typeof domainWatch.previousSnapshot === 'object' ? domainWatch.previousSnapshot : null,
        events: Array.isArray(domainWatch.events) ? domainWatch.events.filter((event) => event && typeof event.timestamp === 'string').slice(-100) : [],
        nextAt: Number.isFinite(domainWatch.nextAt) ? domainWatch.nextAt : null,
        running: false,
        lastStatusKey: typeof domainWatch.lastStatusKey === 'string' ? domainWatch.lastStatusKey : null,
        lastStatusValues: domainWatch.lastStatusValues && typeof domainWatch.lastStatusValues === 'object' ? domainWatch.lastStatusValues : {},
        lastStatusError: Boolean(domainWatch.lastStatusError),
      };
    }
  }

  function clamp(value, min, max, fallback) {
    return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
  }

  function saveSpeedServerPreference() {
    return writeStorage(STORAGE.speedServer, state.selectedSpeedServerId);
  }

  function saveHistory() {
    const saved = writeStorage(STORAGE.history, state.history);
    if (!saved) setNotice('historyStatus', tr('profileStorageError'), true);
    return saved;
  }

  function saveProfiles() {
    const saved = writeStorage(STORAGE.profiles, state.profiles);
    if (!saved) setNotice('profileStatus', tr('profileStorageError'), true);
    return saved;
  }

  function saveMonitor() {
    const saved = writeStorage(STORAGE.monitor, state.monitor);
    if (!saved) setNotice('monitorStatus', tr('profileStorageError'), true);
    return saved;
  }

  function saveDomainWatch() {
    const { enabled, intervalMinutes, domain, previousSnapshot, events, nextAt, lastStatusKey, lastStatusValues, lastStatusError } = state.domainTools.watch;
    const saved = writeStorage(STORAGE.domainWatch, {
      enabled,
      intervalMinutes,
      domain,
      previousSnapshot,
      events: events.slice(-100),
      nextAt,
      lastStatusKey,
      lastStatusValues,
      lastStatusError,
    });
    if (!saved) setNotice('domainWatchStatus', tr('profileStorageError'), true);
    return saved;
  }

  function setNotice(id, message, isError = false) {
    const element = document.getElementById(id);
    if (!element) return;
    element.textContent = message;
    element.classList.toggle('is-error', isError);
  }

  function setTab(tab) {
    if (!TAB_KEYS.includes(tab)) return;
    state.activeTab = tab;
    $$('.advanced-tab').forEach((button) => {
      const active = button.dataset.advTab === tab;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    });
    $$('[data-adv-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.advPanel !== tab;
    });
  }

  function nameForProvider(provider) {
    const keys = {
      cloudflare: 'providerCloudflare', google: 'providerGoogle', quad9: 'providerQuad9', opendns: 'providerOpenDns',
      adguard: 'providerAdGuard', yandex: 'providerYandex', cleanbrowsing: 'providerCleanBrowsing', comodo: 'providerComodo',
    };
    const key = keys[provider.id];
    return key ? (app.t(key) || provider.name) : provider.name;
  }

  function renderSecureProviderOptions() {
    const container = $('#secureProviderOptions');
    if (!container) return;
    const providers = app.getProviders();
    container.innerHTML = providers.map((provider) => {
      const supported = Boolean(provider.dohUrl || provider.dotHostname);
      const endpoints = [provider.dohUrl ? 'DoH' : '', provider.dotHostname ? 'DoT' : ''].filter(Boolean).join(' · ');
      return `
        <label class="advanced-provider-option${supported ? '' : ' is-disabled'}">
          <input type="checkbox" data-secure-provider="${h(provider.id)}" ${supported ? '' : 'disabled'} ${state.secureProviderIds.has(provider.id) ? 'checked' : ''}>
          <span>${h(nameForProvider(provider))}</span>
          <small>${h(endpoints || tr('notSupported'))}</small>
        </label>`;
    }).join('');
  }

  function renderTraceTargets() {
    const select = $('#advancedTraceAddress');
    if (!select) return;
    const servers = app.getSelectedServers();
    const current = state.routeResult?.target || select.value || servers[0]?.address || '';
    if (!servers.length) {
      select.innerHTML = `<option value="">${h(tr('noFamilyServers'))}</option>`;
      return;
    }
    select.innerHTML = servers.map((server) => `<option value="${h(server.address)}">${h(server.name)} · ${h(server.address)}</option>`).join('');
    if (servers.some((server) => server.address === current)) select.value = current;
  }

  function saveSpeedOptions() {
    return writeStorage(STORAGE.speedOptions, {
      ipFamily: state.speedIpFamily,
      streamCount: state.speedStreamCount,
      maxDataMb: state.speedDataLimitMb,
      repeatCount: state.speedRepeatCount,
      speedMode: state.speedMode,
      fullDuplex: state.speedFullDuplex,
      sourceAddress: state.speedSourceAddress,
      customServerUrl: state.speedCustomServerUrl,
    });
  }

  function renderSpeedOptions() {
    const values = {
      ipFamily: state.speedIpFamily,
      streamCount: state.speedStreamCount,
      maxDataMb: state.speedDataLimitMb,
      repeatCount: state.speedRepeatCount,
      speedMode: state.speedMode,
    };
    $$('[data-speed-option]').forEach((select) => {
      const key = select.dataset.speedOption;
      select.value = String(values[key]);
      select.disabled = state.speedTestRunning;
    });
    const fullDuplex = $('#speedFullDuplex');
    if (fullDuplex) { fullDuplex.checked = state.speedFullDuplex; fullDuplex.disabled = state.speedTestRunning; }
    const source = $('#speedSourceAddress');
    if (source) { source.value = state.speedSourceAddress; source.disabled = state.speedTestRunning; }
    const custom = $('#speedCustomServerUrl');
    if (custom) { custom.value = state.speedCustomServerUrl; custom.disabled = state.speedTestRunning; }
    const traffic = state.speedDataLimitMb;
    const modeBase = { quick: 12, standard: 24, accurate: 42 }[state.speedMode] || 24;
    const estimateSeconds = Math.round(modeBase + ((traffic * 8) / 50));
    const estimate = $('#speedEstimate');
    if (estimate) estimate.textContent = tr('speedEstimate', { traffic, duration: estimateSeconds });
    renderSpeedSchedule();
    const device = typeof navigator !== 'undefined' ? navigator : {};
    const connection = device.connection || device.mozConnection || device.webkitConnection || null;
    const cores = Number.isFinite(device.hardwareConcurrency) ? device.hardwareConcurrency : null;
    const memory = Number.isFinite(device.deviceMemory) ? device.deviceMemory : null;
    const connectionLabel = connection?.effectiveType || (Number.isFinite(connection?.downlink) ? `${number(connection.downlink)} Mbps` : '—');
    const context = tr('speedClientContext', {
      cores: cores ?? '—',
      memory: memory ? `${number(memory, 1)} GB` : '—',
      connection: connectionLabel,
      saveData: connection?.saveData ? tr('yes') : tr('no'),
      visibility: state.speedResult?.clientDiagnostics?.hiddenDuring
        ? tr('pageHiddenDuring')
        : (document.hidden ? tr('pageHidden') : tr('pageVisible')),
      lag: Number.isFinite(state.speedResult?.clientDiagnostics?.maxEventLoopLagMs) ? number(state.speedResult.clientDiagnostics.maxEventLoopLagMs) : '—',
      cpu: Number.isFinite(state.speedResult?.serverCpuPercent) ? number(state.speedResult.serverCpuPercent) : '—',
    });
    const warningParts = [tr('speedClientWarning')];
    if (Number.isFinite(state.speedResult?.clientDiagnostics?.maxEventLoopLagMs) && state.speedResult.clientDiagnostics.maxEventLoopLagMs >= 150) {
      warningParts.push(tr('speedEventLoopLag', { ms: number(state.speedResult.clientDiagnostics.maxEventLoopLagMs, 0) }));
    }
    if (connection?.saveData) warningParts.push(tr('speedSaveDataWarning'));
    if ((cores !== null && cores <= 2) || (memory !== null && memory <= 2)) warningParts.push(tr('speedBusyDeviceWarning'));
    if (state.speedRepeatCount > 1) warningParts.push(tr('speedDataRepeatNote'));
    const note = $('#speedClientContextNote');
    if (note) note.textContent = `${context} ${warningParts.join(' ')}`;
    const serverCompare = $('[data-action="compare-speed-servers"]');
    if (serverCompare) {
      serverCompare.disabled = state.speedTestRunning || Boolean(state.speedCustomServerUrl.trim());
      serverCompare.title = state.speedCustomServerUrl.trim() ? tr('speedCustomServerCompareDisabled') : '';
    }
    const familyCompare = $('[data-action="compare-speed-families"]');
    if (familyCompare) {
      familyCompare.disabled = state.speedTestRunning || Boolean(state.speedSourceAddress);
      familyCompare.title = state.speedSourceAddress ? tr('speedFamilyCompareSource') : '';
    }
    const scheduleEnabled = $('#speedScheduleEnabled');
    const scheduleInterval = $('#speedScheduleInterval');
    if (scheduleEnabled) { scheduleEnabled.checked = state.speedSchedule.enabled; scheduleEnabled.disabled = state.speedTestRunning; }
    if (scheduleInterval) { scheduleInterval.value = String(state.speedSchedule.intervalHours); scheduleInterval.disabled = state.speedTestRunning; }
  }

  function saveSpeedSchedule() {
    return writeStorage(STORAGE.speedSchedule, state.speedSchedule);
  }

  function renderSpeedSchedule() {
    const enabled = $('#speedScheduleEnabled');
    const interval = $('#speedScheduleInterval');
    const status = $('#speedScheduleStatus');
    if (enabled) { enabled.checked = Boolean(state.speedSchedule.enabled); enabled.disabled = state.speedTestRunning; }
    if (interval) { interval.value = String(state.speedSchedule.intervalHours); interval.disabled = state.speedTestRunning; }
    if (status) {
      status.textContent = state.speedSchedule.enabled && Number.isFinite(state.speedSchedule.nextAt)
        ? tr('speedScheduleStatusOn', { time: dateTime(state.speedSchedule.nextAt) })
        : tr('speedScheduleStatusOff');
    }
  }

  function armSpeedSchedule() {
    if (speedScheduleTimer) clearTimeout(speedScheduleTimer);
    speedScheduleTimer = null;
    if (!state.speedSchedule.enabled) return;
    const intervalMs = state.speedSchedule.intervalHours * 60 * 60 * 1000;
    if (!Number.isFinite(state.speedSchedule.nextAt) || state.speedSchedule.nextAt <= Date.now()) {
      state.speedSchedule.nextAt = Date.now() + intervalMs;
      saveSpeedSchedule();
    }
    renderSpeedSchedule();
    const delay = Math.max(1000, Math.min(2_147_000_000, state.speedSchedule.nextAt - Date.now()));
    speedScheduleTimer = setTimeout(async () => {
      speedScheduleTimer = null;
      if (!state.speedSchedule.enabled) return;
      if (document.hidden || state.speedTestRunning) {
        state.speedSchedule.nextAt = Date.now() + 60_000;
        saveSpeedSchedule();
        renderSpeedSchedule();
        armSpeedSchedule();
        return;
      }
      state.speedSchedule.nextAt = Date.now() + intervalMs;
      saveSpeedSchedule();
      renderSpeedSchedule();
      try {
        await runSpeedTest(document.getElementById('heroSpeedTestButton'));
      } catch {
        setSpeedStatus(tr('actionFailed'), true);
      }
      armSpeedSchedule();
    }, delay);
  }

  function updateSpeedSchedule() {
    const wasEnabled = state.speedSchedule.enabled;
    state.speedSchedule.enabled = Boolean($('#speedScheduleEnabled')?.checked);
    const intervalHours = Number($('#speedScheduleInterval')?.value);
    state.speedSchedule.intervalHours = [1, 3, 6, 12].includes(intervalHours) ? intervalHours : 3;
    if (!state.speedSchedule.enabled) state.speedSchedule.nextAt = null;
    else if (!wasEnabled || !Number.isFinite(state.speedSchedule.nextAt)) {
      state.speedSchedule.nextAt = Date.now() + (state.speedSchedule.intervalHours * 60 * 60 * 1000);
    } else if (wasEnabled) {
      state.speedSchedule.nextAt = Date.now() + (state.speedSchedule.intervalHours * 60 * 60 * 1000);
    }
    saveSpeedSchedule();
    renderSpeedSchedule();
    armSpeedSchedule();
  }

  function renderSpeedTimeOfDayChart() {
    const container = $('#speedTimeOfDayChart');
    if (!container) return;
    const buckets = Array.from({ length: 24 }, () => ({ download: [], upload: [], count: 0 }));
    for (const run of state.history.speedTests) {
      const time = Date.parse(run.checkedAt);
      if (!Number.isFinite(time)) continue;
      const bucket = buckets[new Date(time).getHours()];
      if (Number.isFinite(run.downloadMbps)) bucket.download.push(run.downloadMbps);
      if (Number.isFinite(run.uploadMbps)) bucket.upload.push(run.uploadMbps);
      bucket.count += 1;
    }
    const plotted = buckets.map((bucket, hour) => ({
      hour,
      download: median(bucket.download),
      upload: median(bucket.upload),
      count: bucket.count,
    })).filter((bucket) => Number.isFinite(bucket.download) || Number.isFinite(bucket.upload));
    if (!plotted.length) {
      container.innerHTML = `<div class="advanced-chart-empty">${h(tr('speedTimeOfDayEmpty'))}</div>`;
      return;
    }
    const width = 620;
    const height = 185;
    const left = 38;
    const right = 12;
    const top = 12;
    const bottom = 25;
    const plotWidth = width - left - right;
    const plotHeight = height - top - bottom;
    const maxValue = Math.max(1, ...plotted.flatMap((item) => [item.download, item.upload]).filter(Number.isFinite));
    const x = (hour) => left + (hour / 23) * plotWidth;
    const y = (value) => top + plotHeight - (value / maxValue) * plotHeight;
    const grid = [0, 0.5, 1].map((ratio) => {
      const py = top + plotHeight - (ratio * plotHeight);
      return `<line x1="${left}" y1="${py}" x2="${width - right}" y2="${py}" stroke="#e9eef5"/><text x="${left - 5}" y="${py + 3}" text-anchor="end" fill="#8491a5" font-size="9">${h(number(maxValue * ratio, 0))}</text>`;
    }).join('');
    const series = [
      { key: 'download', label: tr('downloadSeries'), color: '#3d72f6' },
      { key: 'upload', label: tr('uploadSeries'), color: '#24a879' },
    ];
    const lines = series.map((item) => {
      const samples = plotted.filter((bucket) => Number.isFinite(bucket[item.key]));
      const points = samples.map((bucket) => `${x(bucket.hour).toFixed(1)},${y(bucket[item.key]).toFixed(1)}`).join(' ');
      const dots = samples.map((bucket) => `<circle cx="${x(bucket.hour).toFixed(1)}" cy="${y(bucket[item.key]).toFixed(1)}" r="3.2" fill="${item.color}"><title>${String(bucket.hour).padStart(2, '0')}:00 · ${h(item.label)} ${h(number(bucket[item.key]))} ${h(tr('speedMbit'))} · n=${bucket.count}</title></circle>`).join('');
      return `${points ? `<polyline points="${points}" fill="none" stroke="${item.color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>` : ''}${dots}`;
    }).join('');
    const labels = [0, 6, 12, 18, 23].map((hour) => `<text x="${x(hour)}" y="${height - 5}" text-anchor="middle" fill="#8794a7" font-size="9">${String(hour).padStart(2, '0')}:00</text>`).join('');
    const legend = series.map((item) => `<span><i style="--series-color:${item.color}"></i>${h(item.label)}</span>`).join('');
    container.innerHTML = `<svg class="advanced-chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${h(tr('speedTimeOfDay'))}">${grid}${lines}${labels}</svg><div class="advanced-chart-legend">${legend}</div>`;
  }

  function renderSuite() {
    const tabs = TAB_KEYS.map((tab) => `<button class="advanced-tab${state.activeTab === tab ? ' is-active' : ''}" id="advanced-tab-${tab}" type="button" role="tab" aria-controls="advanced-panel-${tab}" aria-selected="${state.activeTab === tab}" tabindex="${state.activeTab === tab ? '0' : '-1'}" data-adv-tab="${tab}">${h(tr(`tab${tab[0].toUpperCase()}${tab.slice(1)}`))}</button>`).join('');
    root.innerHTML = `
      <div class="advanced-suite-heading">
        <div><div class="panel-kicker">DNS PULSE · TOOLS</div><h2>${h(tr('suiteTitle'))}</h2><p>${h(tr('suiteDescription'))}</p></div>
      </div>
      <div class="advanced-tabs" role="tablist" aria-label="${h(tr('suiteTitle'))}">${tabs}</div>
      <div class="advanced-content">
        <section class="advanced-panel-content" id="advanced-panel-history" role="tabpanel" aria-labelledby="advanced-tab-history" data-adv-panel="history"${state.activeTab === 'history' ? '' : ' hidden'}>
          <div class="advanced-panel-heading"><div><h3>${h(tr('historyTitle'))}</h3><p>${h(tr('historyDescription'))}</p></div><button class="advanced-button advanced-button-quiet" type="button" data-action="clear-history">${h(tr('clearHistory'))}</button></div>
          <div id="historySummary" class="advanced-summary-grid"></div>
          <div class="advanced-history-charts">
            <figure class="advanced-chart-card"><figcaption>${h(tr('dnsLatencyChart'))}</figcaption><div id="historyDnsChart" class="advanced-svg-chart"></div><div id="historyDnsLegend" class="advanced-chart-legend"></div></figure>
            <figure class="advanced-chart-card"><figcaption>${h(tr('dnsAvailabilityChart'))}</figcaption><div id="historyAvailabilityChart" class="advanced-svg-chart"></div><div id="historyAvailabilityLegend" class="advanced-chart-legend"></div></figure>
            <figure class="advanced-chart-card"><figcaption>${h(tr('speedChart'))}</figcaption><div id="historySpeedChart" class="advanced-svg-chart"></div><div id="historySpeedLegend" class="advanced-chart-legend"></div></figure>
          </div>
          <div class="advanced-history-tables">
            <section><h4>${h(tr('dnsHistoryHeading'))}</h4><div class="advanced-table-scroll"><table><thead><tr><th>${h(tr('timeColumn'))}</th><th>${h(tr('respondersColumn'))}</th><th>${h(tr('successColumn'))}</th><th>${h(tr('p50Column'))}</th><th>${h(tr('p95Column'))}</th><th>${h(tr('durationColumn'))}</th></tr></thead><tbody id="dnsHistoryRows"></tbody></table></div></section>
            <section><h4>${h(tr('speedHistoryHeading'))}</h4><div class="advanced-table-scroll"><table><thead><tr><th>${h(tr('timeColumn'))}</th><th>${h(tr('speedLatency'))}</th><th>${h(tr('downloadColumn'))}</th><th>${h(tr('uploadColumn'))}</th><th>${h(tr('speedHistoryMeta'))}</th><th>${h(tr('speedTraffic'))}</th></tr></thead><tbody id="speedHistoryRows"></tbody></table></div></section>
          </div>
          <p id="historyStatus" class="advanced-inline-status" aria-live="polite"></p>
        </section>

        <section class="advanced-panel-content" id="advanced-panel-secure" role="tabpanel" aria-labelledby="advanced-tab-secure" data-adv-panel="secure"${state.activeTab === 'secure' ? '' : ' hidden'}>
          <div class="advanced-panel-heading"><div><h3>${h(tr('secureTitle'))}</h3><p>${h(tr('secureDescription'))}</p></div></div>
          <div class="advanced-form-row">
            <label class="advanced-field"><span>${h(tr('secureDomain'))}</span><input id="secureDnsDomain" maxlength="253" spellcheck="false" autocomplete="off"></label>
            <label class="advanced-field"><span>${h(tr('secureRecordType'))}</span><select id="secureDnsRecordType"><option value="A">A</option><option value="AAAA">AAAA</option><option value="MX">MX</option><option value="TXT">TXT</option><option value="CNAME">CNAME</option><option value="NS">NS</option></select></label>
            <button class="advanced-button advanced-button-primary" type="button" data-action="secure-test">${h(tr('secureRun'))}</button>
          </div>
          <fieldset class="advanced-provider-picker"><legend>${h(tr('secureProviders'))}</legend><div id="secureProviderOptions" class="advanced-provider-grid"></div></fieldset>
          <p id="secureDnsStatus" class="advanced-inline-status" aria-live="polite">${h(tr('secureInitial'))}</p>
          <div id="secureDnsResults" class="advanced-table-scroll"></div>
          <div class="advanced-feature-divider"></div>
          <div class="advanced-panel-heading advanced-compact-heading"><div><h3>${h(tr('dnssecTitle'))}</h3><p>${h(tr('dnssecDescription'))}</p></div><button class="advanced-button" type="button" data-action="dnssec-test">${h(tr('dnssecRun'))}</button></div>
          <p id="dnssecStatus" class="advanced-inline-status" aria-live="polite">${h(tr('dnssecInitial'))}</p>
          <div id="dnssecResults" class="advanced-result-grid"></div>
        </section>

        <section class="advanced-panel-content" id="advanced-panel-domain" role="tabpanel" aria-labelledby="advanced-tab-domain" data-adv-panel="domain"${state.activeTab === 'domain' ? '' : ' hidden'}>
          <div class="advanced-panel-heading"><div><h3>${h(tr('domainLabTitle'))}</h3><p>${h(tr('domainLabDescription'))}</p></div></div>
          <div class="advanced-form-grid advanced-domain-form">
            <label class="advanced-field"><span>${h(tr('domainLabDomain'))}</span><input id="domainAuditDomain" data-domain-field="domain" maxlength="253" spellcheck="false" autocomplete="off"></label>
            <label class="advanced-field"><span>${h(tr('domainLabRecordType'))}</span><select id="domainAuditRecordType" data-domain-field="recordType"><option value="A">A</option><option value="AAAA">AAAA</option><option value="MX">MX</option><option value="TXT">TXT</option><option value="NS">NS</option><option value="SOA">SOA</option><option value="CAA">CAA</option><option value="DS">DS</option><option value="DNSKEY">DNSKEY</option><option value="TLSA">TLSA</option></select></label>
            <label class="advanced-field"><span>${h(tr('domainLabSelector'))}</span><input id="domainAuditSelector" data-domain-field="dkimSelector" maxlength="63" spellcheck="false" autocomplete="off"></label>
            <label class="advanced-field"><span>${h(tr('domainLabBootstrap'))}</span><input id="domainBootstrapHostname" data-domain-field="bootstrapHostname" maxlength="253" spellcheck="false" autocomplete="off"></label>
            <label class="advanced-field"><span>${h(tr('domainLabDoqHost'))}</span><input id="domainDoqHost" data-domain-field="doqHost" maxlength="253" spellcheck="false" autocomplete="off"></label>
          </div>
          <div class="advanced-form-grid advanced-domain-resolver-pair">
            <label class="advanced-field"><span>${h(tr('domainLabLanResolvers'))}</span><input id="domainLanResolvers" data-domain-field="lanResolvers" maxlength="160" spellcheck="false" placeholder="192.168.1.1"></label>
            <label class="advanced-field"><span>${h(tr('domainLabVpnResolvers'))}</span><input id="domainVpnResolvers" data-domain-field="vpnResolvers" maxlength="160" spellcheck="false" placeholder="10.8.0.1"></label>
          </div>
          <div class="advanced-domain-actions"><button class="advanced-button advanced-button-primary" type="button" data-action="domain-audit">${h(tr('domainLabRun'))}</button></div>
          <p id="domainAuditStatus" class="advanced-inline-status" aria-live="polite">${h(tr('domainLabInitial'))}</p>
          <div id="domainAuditResults" class="advanced-domain-results"></div>

          <div class="advanced-feature-divider"></div>
          <section class="advanced-domain-subpanel">
            <div class="advanced-panel-heading advanced-compact-heading"><div><h3>${h(tr('domainLabFailoverTitle'))}</h3><p>${h(tr('domainLabFailoverDescription'))}</p></div></div>
            <div class="advanced-form-row advanced-domain-form-row">
              <label class="advanced-field"><span>${h(tr('domainLabResolvers'))}</span><input id="domainFailoverResolvers" data-domain-field="failoverResolvers" maxlength="400" spellcheck="false"></label>
              <label class="advanced-field"><span>${h(tr('domainLabRecordType'))}</span><select id="domainFailoverRecordType" data-domain-field="failoverRecordType"><option value="A">A</option><option value="AAAA">AAAA</option><option value="MX">MX</option><option value="TXT">TXT</option><option value="CNAME">CNAME</option><option value="NS">NS</option></select></label>
              <button class="advanced-button" type="button" data-action="domain-failover">${h(tr('domainLabFailoverRun'))}</button>
            </div>
            <p id="domainFailoverStatus" class="advanced-inline-status" aria-live="polite">${h(tr('domainLabFailoverInitial'))}</p>
            <div id="domainFailoverResults" class="advanced-domain-results"></div>
          </section>

          <div class="advanced-feature-divider"></div>
          <section class="advanced-domain-subpanel">
            <div class="advanced-panel-heading advanced-compact-heading"><div><h3>${h(tr('domainLabAxfrTitle'))}</h3><p>${h(tr('domainLabAxfrWarning'))}</p></div></div>
            <div class="advanced-form-row advanced-domain-form-row">
              <label class="advanced-field"><span>${h(tr('domainLabAxfrZone'))}</span><input id="domainAxfrDomain" data-domain-field="axfrDomain" maxlength="253" spellcheck="false" autocomplete="off"></label>
              <button class="advanced-button" type="button" data-action="domain-axfr" disabled>${h(tr('domainLabAxfrRun'))}</button>
            </div>
            <label class="advanced-monitor-toggle advanced-domain-consent"><input id="domainAxfrConfirmed" type="checkbox"><span>${h(tr('domainLabAxfrConfirm'))}</span></label>
            <p id="domainAxfrStatus" class="advanced-inline-status" aria-live="polite"></p>
            <div id="domainAxfrResults" class="advanced-domain-results"></div>
          </section>

          <div class="advanced-feature-divider"></div>
          <section class="advanced-domain-subpanel">
            <div class="advanced-panel-heading advanced-compact-heading"><div><h3>${h(tr('domainLabEnvironmentTitle'))}</h3><p>${h(tr('domainLabEnvironmentDescription'))}</p></div><button class="advanced-button" type="button" data-action="domain-environment">${h(tr('domainLabEnvironmentRun'))}</button></div>
            <p id="domainEnvironmentStatus" class="advanced-inline-status" aria-live="polite"></p>
            <div id="domainEnvironmentResults" class="advanced-domain-results"></div>
          </section>

          <div class="advanced-feature-divider"></div>
          <section class="advanced-domain-subpanel">
            <div class="advanced-panel-heading advanced-compact-heading"><div><h3>${h(tr('domainLabWatchTitle'))}</h3><p>${h(tr('domainLabWatchDescription'))}</p></div></div>
            <div class="advanced-domain-watch-controls">
              <label class="advanced-monitor-toggle"><input id="domainWatchEnabled" type="checkbox"><span>${h(tr('domainLabWatchEnable'))}</span></label>
              <label class="advanced-field"><span>${h(tr('domainLabWatchInterval'))}</span><select id="domainWatchInterval"><option value="5">5 min</option><option value="15">15 min</option><option value="60">1 h</option><option value="360">6 h</option></select></label>
              <button class="advanced-button" type="button" data-action="domain-watch-now">${h(tr('domainLabWatchNow'))}</button>
            </div>
            <div class="advanced-domain-watch-actions"><button class="advanced-button" type="button" data-action="domain-watch-notifications">${h(tr('domainLabWatchNotifications'))}</button><button class="advanced-button" type="button" data-action="domain-watch-export">${h(tr('domainLabWatchExport'))}</button><button class="advanced-button advanced-button-primary" type="button" data-action="domain-export-package">${h(tr('domainLabExportPackage'))}</button></div>
            <p id="domainWatchStatus" class="advanced-inline-status" aria-live="polite">${h(tr('domainLabWatchStatusOff'))}</p>
            <p class="advanced-info-note">${h(tr('domainLabSensitiveNote'))}</p>
            <div id="domainWatchResults" class="advanced-domain-watch-results"></div>
          </section>
        </section>

        <section class="advanced-panel-content" id="advanced-panel-families" role="tabpanel" aria-labelledby="advanced-tab-families" data-adv-panel="families"${state.activeTab === 'families' ? '' : ' hidden'}>
          <div class="advanced-panel-heading"><div><h3>${h(tr('familyTitle'))}</h3><p>${h(tr('familyDescription'))}</p></div><button class="advanced-button advanced-button-primary" type="button" data-action="family-test">${h(tr('familyRun'))}</button></div>
          <p id="familyStatus" class="advanced-inline-status" aria-live="polite">${h(tr('familyInitial'))}</p>
          <div id="familyResults" class="advanced-family-results"></div>
        </section>

        <section class="advanced-panel-content" id="advanced-panel-trace" role="tabpanel" aria-labelledby="advanced-tab-trace" data-adv-panel="trace"${state.activeTab === 'trace' ? '' : ' hidden'}>
          <div class="advanced-panel-heading"><div><h3>${h(tr('traceTitle'))}</h3><p>${h(tr('traceDescription'))}</p></div></div>
          <div class="advanced-form-row advanced-trace-row"><label class="advanced-field"><span>${h(tr('traceTarget'))}</span><select id="advancedTraceAddress"></select></label><button class="advanced-button advanced-button-primary" type="button" data-action="trace-route">${h(tr('traceRun'))}</button></div>
          <p id="traceStatus" class="advanced-inline-status" aria-live="polite">${h(tr('traceInitial'))}</p>
          <div id="traceResults" class="advanced-trace-result"></div>
        </section>

        <section class="advanced-panel-content" id="advanced-panel-ping" role="tabpanel" aria-labelledby="advanced-tab-ping" data-adv-panel="ping"${state.activeTab === 'ping' ? '' : ' hidden'}>
          <div class="advanced-panel-heading"><div><h3>${h(tr('pingLabTitle'))}</h3><p>${h(tr('pingLabDescription'))}</p></div><button class="advanced-button" type="button" data-action="ping-refresh">${h(tr('pingRefreshTargets'))}</button></div>
          <div id="pingTargetOptions" class="advanced-ping-target-grid"><p>${h(tr('pingLoadingTargets'))}</p></div>
          <div class="advanced-form-row advanced-ping-options">
            <label class="advanced-field"><span>${h(tr('pingDuration'))}</span><select id="pingDuration"><option value="30">30 s</option><option value="60">60 s</option><option value="120">120 s</option></select></label>
            <label class="advanced-field"><span>${h(tr('pingFamily'))}</span><select id="pingFamily"><option value="auto">${h(tr('speedIpFamilyAuto'))}</option><option value="4">IPv4</option><option value="6">IPv6</option><option value="compare">${h(tr('pingFamilyCompare'))}</option></select></label>
            <label class="advanced-field"><span>${h(tr('pingPacketSize'))}</span><input id="pingPacketSize" type="number" min="32" max="1472" step="8"></label>
            <label class="advanced-field"><span>${h(tr('pingSource'))}</span><select id="pingSourceAddress"></select></label>
          </div>
          <div class="advanced-ping-checks">
            <label><input id="pingDontFragment" type="checkbox"><span>${h(tr('pingDontFragment'))}</span></label>
            <label><input id="pingCheckRateLimit" type="checkbox"><span>${h(tr('pingCheckRateLimit'))}</span></label>
            <label><input id="pingCheckMtu" type="checkbox"><span>${h(tr('pingCheckMtu'))}</span></label>
            <label><input id="pingIncludeTrace" type="checkbox"><span>${h(tr('pingIncludeTrace'))}</span></label>
          </div>
          <div class="advanced-ping-actions"><button class="advanced-button advanced-button-primary" type="button" data-action="ping-run">${h(tr('pingRun'))}</button><button class="advanced-button" type="button" data-action="ping-stop" hidden>${h(tr('pingStop'))}</button></div>
          <p id="pingLabStatus" class="advanced-inline-status" aria-live="polite">${h(tr('pingNoTargets'))}</p>
          <p id="pingLabRouteStatus" class="advanced-inline-status"></p>
          <figure class="advanced-chart-card advanced-ping-chart"><figcaption>${h(tr('pingChartTitle'))}</figcaption><div id="pingLabChart" class="advanced-ping-chart-content"></div></figure>
          <div id="pingLabResults" class="advanced-ping-results"></div>
          <p class="advanced-info-note">${h(tr('pingTraceCaveat'))}</p>
          <section class="advanced-ping-alerts">
            <div class="advanced-panel-heading advanced-compact-heading"><div><h4>${h(tr('pingAlertsTitle'))}</h4></div><div><button class="advanced-button" type="button" data-action="ping-notification-permission">${h(tr('pingPermission'))}</button><button class="advanced-button" type="button" data-action="ping-export-events">${h(tr('pingExportEvents'))}</button></div></div>
            <div class="advanced-form-row advanced-ping-alert-settings"><label class="advanced-field"><span>${h(tr('pingAlertP95'))}</span><input id="pingAlertP95" type="number" min="0" max="60000" step="5"></label><label class="advanced-field"><span>${h(tr('pingAlertLoss'))}</span><input id="pingAlertLoss" type="number" min="0" max="100" step="1"></label></div>
            <div class="advanced-table-scroll"><table class="advanced-table"><thead><tr><th>${h(tr('pingEventTime'))}</th><th>${h(tr('pingEventTarget'))}</th><th>${h(tr('pingEventType'))}</th><th>${h(tr('pingEventValue'))}</th></tr></thead><tbody id="pingLabEvents"></tbody></table></div>
          </section>
        </section>

        <section class="advanced-panel-content" id="advanced-panel-speed" role="tabpanel" aria-labelledby="advanced-tab-speed" data-adv-panel="speed"${state.activeTab === 'speed' ? '' : ' hidden'}>
          <div class="advanced-panel-heading"><div><h3>${h(tr('speedSettingsTitle'))}</h3><p>${h(tr('speedSettingsDescription'))}</p></div></div>
          <p class="advanced-info-note">${h(tr('speedTestNote'))}</p>
          <div class="advanced-speed-options">
            <label class="advanced-field"><span>${h(tr('speedModeLabel'))}</span><select id="speedModeOption" data-speed-option="speedMode"><option value="quick">${h(tr('speedModeQuick'))}</option><option value="standard">${h(tr('speedModeStandard'))}</option><option value="accurate">${h(tr('speedModeAccurate'))}</option></select></label>
            <label class="advanced-field"><span>${h(tr('speedIpFamilyLabel'))}</span><select id="speedIpFamilyOption" data-speed-option="ipFamily"><option value="auto">${h(tr('speedIpFamilyAuto'))}</option><option value="4">${h(tr('speedIpFamilyV4'))}</option><option value="6">${h(tr('speedIpFamilyV6'))}</option></select></label>
            <label class="advanced-field"><span>${h(tr('speedStreamCountLabel'))}</span><select id="speedStreamCountOption" data-speed-option="streamCount"><option value="1">${h(tr('speedStreamOne'))}</option><option value="4">${h(tr('speedStreamFour'))}</option><option value="8">${h(tr('speedStreamEight'))}</option></select></label>
            <label class="advanced-field"><span>${h(tr('speedDataLimitLabel'))}</span><select id="speedDataLimitOption" data-speed-option="maxDataMb"><option value="25">${h(tr('speedDataLimit25'))}</option><option value="100">${h(tr('speedDataLimit100'))}</option><option value="360">${h(tr('speedDataLimit360'))}</option></select></label>
            <label class="advanced-field"><span>${h(tr('speedRepeatCountLabel'))}</span><select id="speedRepeatCountOption" data-speed-option="repeatCount"><option value="1">${h(tr('speedRepeatOne'))}</option><option value="3">${h(tr('speedRepeatThree'))}</option></select></label>
          </div>
          <p id="speedEstimate" class="advanced-info-note advanced-speed-estimate"></p>
          <label class="advanced-ping-check"><input id="speedFullDuplex" type="checkbox"><span>${h(tr('speedFullDuplex'))}</span></label>
          <label class="advanced-field advanced-speed-source"><span>${h(tr('speedSourceLabel'))}</span><select id="speedSourceAddress"></select></label>
          <p id="speedClientContextNote" class="advanced-info-note advanced-speed-context-note"></p>
          <div class="advanced-field advanced-custom-server"><label for="speedCustomServerUrl">${h(tr('speedCustomServer'))}</label><input id="speedCustomServerUrl" type="url" maxlength="512" spellcheck="false" autocomplete="url" placeholder="${h(tr('speedCustomServerPlaceholder'))}"><small>${h(tr('speedCustomServerHint'))}</small></div>
          <div class="advanced-speed-server-controls">
            <label class="advanced-field" for="advancedSpeedServerSelect"><span>${h(tr('speedServerSelect'))}</span><select id="advancedSpeedServerSelect" data-speed-server-select aria-label="${h(tr('speedServerSelect'))}"><option value="auto">${h(tr('speedAutoOption'))}</option></select></label>
            <button class="advanced-button" type="button" data-action="refresh-speed-servers">${h(tr('speedRefreshServers'))}</button>
          </div>
          <p class="advanced-inline-status advanced-speed-catalog-status" data-speed-server-status aria-live="polite">${h(tr('speedServersChecking'))}</p>
          <p class="advanced-speed-location" data-speed-location>${h(tr('speedLocationPending'))}</p>
          <p class="advanced-speed-nearest" data-speed-nearest></p>
          <p class="advanced-speed-geolocation-note">${h(tr('speedLocationCaveat'))}</p>
          <p class="advanced-info-note advanced-speed-manual-note">${h(tr('speedManualHint'))}</p>
          <section class="advanced-speed-schedule">
            <h4>${h(tr('speedScheduleTitle'))}</h4>
            <div class="advanced-speed-schedule-row"><label><input id="speedScheduleEnabled" type="checkbox"><span>${h(tr('speedScheduleEnabled'))}</span></label><label class="advanced-field"><span>${h(tr('speedScheduleInterval'))}</span><select id="speedScheduleInterval"><option value="1">1 h</option><option value="3">3 h</option><option value="6">6 h</option><option value="12">12 h</option></select></label></div>
            <p id="speedScheduleStatus" class="advanced-inline-status"></p>
          </section>
          <figure class="advanced-chart-card advanced-speed-time-chart"><figcaption>${h(tr('speedTimeOfDay'))}</figcaption><div id="speedTimeOfDayChart" class="advanced-svg-chart"></div></figure>
          <div class="advanced-speed-comparisons">
            <button class="advanced-button" type="button" data-action="compare-speed-streams">${h(tr('speedCompareStreams'))}</button>
            <button class="advanced-button" type="button" data-action="compare-speed-families">${h(tr('speedCompareFamilies'))}</button>
            <button class="advanced-button" type="button" data-action="compare-speed-servers">${h(tr('speedCompareServers'))}</button>
          </div>
          <p id="speedStatus" class="advanced-inline-status" aria-live="polite" data-speed-status>${h(tr('speedInitial'))}</p>
          <div class="speed-live-panel" data-speed-live></div>
          <div id="speedResults" class="advanced-speed-results"></div>
          <div id="speedQualityWarning" class="advanced-speed-quality-warning" hidden><span></span><button class="advanced-button" type="button" data-action="repeat-speed-test">${h(tr('speedRepeatNow'))}</button></div>
          <section id="speedComparisonResults" class="advanced-speed-comparison-results" aria-label="${h(tr('speedComparisonTitle'))}" hidden></section>
        </section>

        <section class="advanced-panel-content" id="advanced-panel-profiles" role="tabpanel" aria-labelledby="advanced-tab-profiles" data-adv-panel="profiles"${state.activeTab === 'profiles' ? '' : ' hidden'}>
          <div class="advanced-panel-heading"><div><h3>${h(tr('profilesTitle'))}</h3><p>${h(tr('profilesDescription'))}</p></div><div class="advanced-profile-file-actions"><button class="advanced-button" type="button" data-action="export-profiles">${h(tr('exportProfiles'))}</button><label class="advanced-button advanced-file-button">${h(tr('importProfiles'))}<input id="profileImportFile" type="file" accept="application/json,.json" hidden></label></div></div>
          <div class="advanced-profile-create"><label class="advanced-field"><span>${h(tr('profileName'))}</span><input id="profileNameInput" maxlength="80" placeholder="${h(tr('profileNamePlaceholder'))}"></label><button class="advanced-button advanced-button-primary" type="button" data-action="save-profile">${h(tr('saveProfile'))}</button></div>
          <p id="profileStatus" class="advanced-inline-status" aria-live="polite"></p>
          <div id="savedProfiles" class="advanced-profile-list"></div>
        </section>

        <section class="advanced-panel-content" id="advanced-panel-monitor" role="tabpanel" aria-labelledby="advanced-tab-monitor" data-adv-panel="monitor"${state.activeTab === 'monitor' ? '' : ' hidden'}>
          <div class="advanced-panel-heading"><div><h3>${h(tr('monitorTitle'))}</h3><p>${h(tr('monitorDescription'))}</p></div></div>
          <label class="advanced-monitor-toggle"><input id="monitorEnabled" type="checkbox"><span>${h(tr('monitorEnabled'))}</span></label>
          <div class="advanced-form-grid">
            <label class="advanced-field"><span>${h(tr('monitorInterval'))}</span><select id="monitorInterval"><option value="30">30 s</option><option value="60">1 min</option><option value="120">2 min</option><option value="300">5 min</option></select></label>
            <label class="advanced-field"><span>${h(tr('monitorLatencyLimit'))}</span><input id="monitorLatencyThreshold" type="number" min="0" max="60000" step="5"></label>
            <label class="advanced-field"><span>${h(tr('monitorAvailabilityLimit'))}</span><input id="monitorAvailabilityThreshold" type="number" min="0" max="100" step="5"></label>
          </div>
          <div class="advanced-monitor-actions"><button class="advanced-button" type="button" data-action="notification-permission">${h(tr('monitorNotifyPermission'))}</button><span id="monitorPermissionStatus" class="advanced-inline-status"></span></div>
          <p id="monitorStatus" class="advanced-monitor-status" aria-live="polite"></p>
        </section>

        <section class="advanced-panel-content" id="advanced-panel-report" role="tabpanel" aria-labelledby="advanced-tab-report" data-adv-panel="report"${state.activeTab === 'report' ? '' : ' hidden'}>
          <div class="advanced-panel-heading"><div><h3>${h(tr('reportTitle'))}</h3><p>${h(tr('reportDescription'))}</p></div></div>
          <p class="advanced-info-note">${h(tr('reportPrivacy'))}</p>
          <button class="advanced-button advanced-button-primary" type="button" data-action="open-report">${h(tr('openReport'))}</button>
        </section>
      </div>`;

    renderSecureProviderOptions();
    renderTraceTargets();
    renderHistory();
    renderPingLabControls();
    renderSpeedSchedule();
    renderSpeedTimeOfDayChart();
    renderProfiles();
    renderMonitor();
    renderSecureResults();
    renderDnssecResults();
    renderFamilyResults();
    renderRouteResults();
    renderDomainToolDefaults();
    renderDomainTools();
    renderSpeedOptions();
    renderSpeedResults();
    renderSpeedComparison();
    setTab(state.activeTab);
  }

  function summarizeDnsRun(detail) {
    const results = Array.isArray(detail?.results) ? detail.results : [];
    const mode = detail?.settings?.mode;
    const dnsTested = mode === 'ping' ? [] : results.filter((result) => result.dns?.tested);
    const dnsResponded = dnsTested.filter((result) => result.dns?.responded);
    const dnsOk = dnsTested.filter((result) => result.dns?.responded && result.dns?.rcode === 0 && !result.dns?.truncated);
    const dnsAvailable = dnsTested.filter((result) => result.dns?.responded && [0, 3].includes(result.dns?.rcode) && !result.dns?.truncated);
    const pingTested = mode === 'dns' ? [] : results.filter((result) => result.ping?.tested);
    const pingReachable = pingTested.filter((result) => result.ping?.reachable);
    const samples = dnsResponded.flatMap((result) => (
      Array.isArray(result.dns.samplesMs) && result.dns.samplesMs.length
        ? result.dns.samplesMs.filter(Number.isFinite)
        : (Number.isFinite(result.dns.ms) ? [result.dns.ms] : [])
    ));
    return {
      checkedAt: detail.checkedAt || new Date().toISOString(),
      durationMs: Number.isFinite(detail.durationMs) ? detail.durationMs : null,
      serverCount: results.length,
      dnsTested: dnsTested.length,
      dnsResponded: dnsResponded.length,
      dnsOk: dnsOk.length,
      dnsAvailable: dnsAvailable.length,
      dnsReplyPercent: dnsTested.length ? (dnsResponded.length / dnsTested.length) * 100 : null,
      dnsAvailabilityPercent: dnsTested.length ? (dnsAvailable.length / dnsTested.length) * 100 : null,
      dnsOkPercent: dnsTested.length ? (dnsOk.length / dnsTested.length) * 100 : null,
      pingTested: pingTested.length,
      pingReachable: pingReachable.length,
      pingPercent: pingTested.length ? (pingReachable.length / pingTested.length) * 100 : null,
      mode: ['dns', 'ping', 'both'].includes(mode) ? mode : 'both',
      dnsP50: median(samples),
      dnsP95: percentile(samples, 95),
      recordType: String(detail.settings?.recordType || ''),
    };
  }

  function recordDnsRun(detail) {
    const summary = summarizeDnsRun(detail);
    if (summary.dnsTested === 0) return;
    state.lastRunSummary = summary;
    state.history.runs.unshift(summary);
    state.history.runs = state.history.runs.slice(0, HISTORY_LIMIT);
    saveHistory();
    renderHistory();
    checkMonitor(summary);
  }

  function renderHistory() {
    const summary = $('#historySummary');
    const dnsRows = $('#dnsHistoryRows');
    const speedRows = $('#speedHistoryRows');
    if (!summary || !dnsRows || !speedRows) return;
    const latest = state.history.runs[0];
    summary.innerHTML = [
      [tr('historyRuns'), number(state.history.runs.length, 0)],
      [tr('historyAvailability'), latest?.dnsAvailabilityPercent == null ? '—' : `${number(latest.dnsAvailabilityPercent, 0)}%`],
      [tr('historyLatency'), latest?.dnsP50 == null ? '—' : `${number(latest.dnsP50)} ms`],
    ].map(([label, value]) => `<article class="advanced-summary-card"><span>${h(label)}</span><strong>${h(value)}</strong></article>`).join('');

    const chronologicalRuns = [...state.history.runs].reverse();
    renderLineChart($('#historyDnsChart'), chronologicalRuns, [
      { key: 'dnsP50', label: tr('dnsP50Series'), color: '#3d72f6' },
      { key: 'dnsP95', label: tr('dnsP95Series'), color: '#d49427' },
    ], { max: null, suffix: ' ms', empty: tr('historyEmpty') });
    renderLegend($('#historyDnsLegend'), [
      { label: tr('dnsP50Series'), color: '#3d72f6' },
      { label: tr('dnsP95Series'), color: '#d49427' },
    ]);
    renderLineChart($('#historyAvailabilityChart'), chronologicalRuns, [
      { key: 'dnsReplyPercent', label: tr('dnsReplySeries'), color: '#3d72f6' },
      { key: 'dnsOkPercent', label: tr('dnsOkSeries'), color: '#24a879' },
    ], { max: 100, suffix: '%', empty: tr('historyEmpty') });
    renderLegend($('#historyAvailabilityLegend'), [
      { label: tr('dnsReplySeries'), color: '#3d72f6' },
      { label: tr('dnsOkSeries'), color: '#24a879' },
    ]);
    const chronologicalSpeed = [...state.history.speedTests].reverse();
    renderLineChart($('#historySpeedChart'), chronologicalSpeed, [
      { key: 'downloadMbps', label: tr('downloadSeries'), color: '#3d72f6' },
      { key: 'uploadMbps', label: tr('uploadSeries'), color: '#24a879' },
    ], { max: null, suffix: ` ${tr('speedMbit')}`, empty: tr('speedHistoryEmpty') });
    renderLegend($('#historySpeedLegend'), [
      { label: tr('downloadSeries'), color: '#3d72f6' },
      { label: tr('uploadSeries'), color: '#24a879' },
    ]);
    renderSpeedTimeOfDayChart();

    dnsRows.innerHTML = state.history.runs.length
      ? state.history.runs.slice(0, 12).map((run) => `<tr>
          <td>${h(dateTime(run.checkedAt))}</td>
          <td>${h(run.dnsResponded)}/${h(run.dnsTested)}</td>
          <td>${h(run.dnsOk)}/${h(run.dnsTested)}</td>
          <td>${run.dnsP50 == null ? '—' : `${h(number(run.dnsP50))} ms`}</td>
          <td>${run.dnsP95 == null ? '—' : `${h(number(run.dnsP95))} ms`}</td>
          <td>${run.durationMs == null ? '—' : `${h(number(run.durationMs / 1000))} s`}</td>
        </tr>`).join('')
      : `<tr><td colspan="6" class="advanced-empty-cell">${h(tr('historyEmpty'))}</td></tr>`;
    speedRows.innerHTML = state.history.speedTests.length
      ? state.history.speedTests.slice(0, 12).map((run) => `<tr>
          <td>${h(dateTime(run.checkedAt))}</td>
          <td>${run.latencyMs == null ? '—' : `${h(number(run.latencyMs))} ms`}</td>
          <td>${run.downloadMbps == null ? '—' : `${h(number(run.downloadMbps))} ${h(tr('speedMbit'))}`}</td>
          <td>${run.uploadMbps == null ? '—' : `${h(number(run.uploadMbps))} ${h(tr('speedMbit'))}`}</td>
          <td>${run.comparisonLabel ? `${h(run.comparisonLabel)} · ` : ''}${h(run.ipFamily === 4 ? 'IPv4' : (run.ipFamily === 6 ? 'IPv6' : 'Auto'))} · ${h(run.streamCount ?? 4)} · ${h(run.repeatCount ?? 1)}× · ${h(run.maxDataMb ?? 100)} MB</td>
          <td>${h(formatBytes(run.totalDataBytes ?? ((run.downloadBytes || 0) + (run.uploadBytes || 0))))}</td>
        </tr>`).join('')
      : `<tr><td colspan="6" class="advanced-empty-cell">${h(tr('speedHistoryEmpty'))}</td></tr>`;
  }

  function renderLegend(container, series) {
    if (!container) return;
    container.innerHTML = series.map((item) => `<span><i style="--series-color:${item.color}"></i>${h(item.label)}</span>`).join('');
  }

  function renderLineChart(container, records, series, options = {}) {
    if (!container) return;
    const getValue = (record, key) => {
      const raw = record?.[key];
      if (raw === null || raw === undefined || raw === '') return null;
      const value = Number(raw);
      return Number.isFinite(value) ? value : null;
    };
    const values = records.flatMap((record) => series.map((item) => getValue(record, item.key)).filter((value) => value !== null));
    if (!records.length || !values.length) {
      container.innerHTML = `<div class="advanced-chart-empty">${h(options.empty || tr('historyEmpty'))}</div>`;
      return;
    }
    const width = 620;
    const height = 175;
    const left = 42;
    const right = 14;
    const top = 12;
    const bottom = 27;
    const plotWidth = width - left - right;
    const plotHeight = height - top - bottom;
    const max = Number.isFinite(options.max) ? options.max : Math.max(...values, 1);
    const safeMax = max > 0 ? max : 1;
    const coordinateX = (index) => left + (records.length < 2 ? plotWidth / 2 : (index / (records.length - 1)) * plotWidth);
    const coordinateY = (value) => top + plotHeight - (Math.max(0, value) / safeMax) * plotHeight;
    const grid = [0, 0.5, 1].map((ratio) => {
      const y = top + plotHeight - ratio * plotHeight;
      const label = number(safeMax * ratio, safeMax > 100 ? 0 : 1);
      return `<line x1="${left}" y1="${y.toFixed(1)}" x2="${width - right}" y2="${y.toFixed(1)}" stroke="#e9eef5" stroke-width="1"/><text x="${left - 7}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="#8491a5" font-size="9">${h(label)}</text>`;
    }).join('');
    const paths = series.map((item) => {
      const points = records.map((record, index) => {
        const value = getValue(record, item.key);
        return value !== null ? `${coordinateX(index).toFixed(1)},${coordinateY(value).toFixed(1)}` : null;
      }).filter(Boolean);
      if (!points.length) return '';
      const circles = records.map((record, index) => {
        const value = getValue(record, item.key);
        if (value === null) return '';
        const title = `${dateTime(record.checkedAt)} · ${item.label}: ${number(value)}${options.suffix || ''}`;
        return `<circle cx="${coordinateX(index).toFixed(1)}" cy="${coordinateY(value).toFixed(1)}" r="3.2" fill="${item.color}" stroke="#fff" stroke-width="1.5"><title>${h(title)}</title></circle>`;
      }).join('');
      return `<polyline points="${points.join(' ')}" fill="none" stroke="${item.color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>${circles}`;
    }).join('');
    const firstDate = shortTime(records[0]?.checkedAt);
    const lastDate = shortTime(records[records.length - 1]?.checkedAt);
    const axis = `<text x="${left}" y="${height - 6}" fill="#8794a7" font-size="9">${h(firstDate)}</text><text x="${width - right}" y="${height - 6}" text-anchor="end" fill="#8794a7" font-size="9">${h(lastDate)}</text>`;
    container.innerHTML = `<svg class="advanced-chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${h(series.map((item) => item.label).join(', '))}">${grid}${paths}${axis}</svg>`;
  }

  function renderProfiles() {
    const container = $('#savedProfiles');
    if (!container) return;
    if (!state.profiles.length) {
      container.innerHTML = `<p class="advanced-empty-state">${h(tr('noProfiles'))}</p>`;
      return;
    }
    container.innerHTML = state.profiles.map((profile) => `<article class="advanced-profile-card">
      <div class="advanced-profile-copy"><strong>${h(profile.name)}</strong><small>${h(profile.servers.length)} · ${h(dateTime(profile.savedAt))}</small><div class="advanced-profile-addresses">${h(profile.servers.map((item) => item.address).join(' · '))}</div></div>
      <div class="advanced-profile-actions"><button class="advanced-button" type="button" data-action="load-profile" data-profile-id="${h(profile.id)}">${h(tr('loadProfile'))}</button><button class="advanced-button advanced-button-danger" type="button" data-action="delete-profile" data-profile-id="${h(profile.id)}">${h(tr('deleteProfile'))}</button></div>
    </article>`).join('');
  }

  function normalizeProfile(profile) {
    if (!profile || typeof profile !== 'object' || typeof profile.name !== 'string' || !Array.isArray(profile.servers)) return null;
    const name = profile.name.trim().slice(0, 80);
    const servers = profile.servers.filter((server) => server && typeof server.address === 'string' && server.address.trim().length <= 253)
      .slice(0, PROFILE_SERVER_LIMIT).map((server) => ({
        name: typeof server.name === 'string' ? server.name.slice(0, 80) : '',
        address: server.address.trim(),
      })).filter((server) => server.address);
    if (!name || !servers.length) return null;
    const rawSettings = profile.settings && typeof profile.settings === 'object' ? profile.settings : {};
    const settings = {
      domain: typeof rawSettings.domain === 'string' && rawSettings.domain.length <= 253 ? rawSettings.domain : 'example.com',
      recordType: ['A', 'AAAA', 'MX', 'TXT', 'CNAME', 'NS'].includes(String(rawSettings.recordType).toUpperCase()) ? String(rawSettings.recordType).toUpperCase() : 'A',
      attempts: [1, 3, 5].includes(Number(rawSettings.attempts)) ? Number(rawSettings.attempts) : 1,
      timeoutMs: [1000, 2000, 3000, 5000].includes(Number(rawSettings.timeoutMs)) ? Number(rawSettings.timeoutMs) : 2000,
      mode: ['both', 'dns', 'ping'].includes(rawSettings.mode) ? rawSettings.mode : 'both',
      concurrency: [1, 4, 8, 16].includes(Number(rawSettings.concurrency)) ? Number(rawSettings.concurrency) : 16,
      intervalSeconds: [30, 60, 120, 300].includes(Number(rawSettings.intervalSeconds)) ? Number(rawSettings.intervalSeconds) : 60,
      autoRun: typeof rawSettings.autoRun === 'boolean' ? rawSettings.autoRun : false,
    };
    return {
      id: typeof profile.id === 'string' && profile.id.length <= 100 ? profile.id : makeId(),
      name,
      savedAt: typeof profile.savedAt === 'string' && Number.isFinite(Date.parse(profile.savedAt)) ? profile.savedAt : new Date().toISOString(),
      servers,
      settings,
    };
  }

  function makeId() {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
  }

  function saveCurrentProfile() {
    const nameInput = $('#profileNameInput');
    const name = nameInput?.value.trim();
    const servers = app.getSelectedServers();
    if (!servers.length) {
      setNotice('profileStatus', tr('profileServersRequired'), true);
      return;
    }
    if (!name) {
      setNotice('profileStatus', tr('profileName'), true);
      nameInput?.focus();
      return;
    }
    const profile = normalizeProfile({ id: makeId(), name, savedAt: new Date().toISOString(), servers, settings: app.getSettings() });
    if (!profile) {
      setNotice('profileStatus', tr('profileInvalid'), true);
      return;
    }
    state.profiles.unshift(profile);
    state.profiles = state.profiles.slice(0, PROFILE_LIMIT);
    const saved = saveProfiles();
    renderProfiles();
    if (saved) setNotice('profileStatus', tr('profileSaved'));
  }

  function loadProfile(id) {
    const profile = state.profiles.find((item) => item.id === id);
    if (!profile) return;
    app.applyServerProfile(profile);
    setNotice('profileStatus', tr('profileLoaded'));
  }

  function deleteProfile(id) {
    state.profiles = state.profiles.filter((profile) => profile.id !== id);
    const saved = saveProfiles();
    renderProfiles();
    if (saved) setNotice('profileStatus', tr('profileDeleted'));
  }

  function downloadTextFile(filename, content, type = 'application/json;charset=utf-8') {
    const blob = new Blob([content], { type });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function exportProfiles() {
    if (!state.profiles.length) {
      setNotice('profileStatus', tr('profileExportEmpty'), true);
      return;
    }
    const output = { format: PROFILE_FORMAT, version: 1, profiles: state.profiles };
    downloadTextFile(`dns-pulse-profiles-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(output, null, 2));
    setNotice('profileStatus', tr('exportProfiles'));
  }

  async function importProfiles(file) {
    if (!file) return;
    if (file.size > 200 * 1024) {
      setNotice('profileStatus', tr('profileTooLarge'), true);
      return;
    }
    try {
      const parsed = JSON.parse(await file.text());
      const candidates = Array.isArray(parsed?.profiles) ? parsed.profiles : (parsed?.servers ? [parsed] : []);
      if (parsed?.format && parsed.format !== PROFILE_FORMAT) throw new Error('format');
      const imported = candidates.map((profile) => normalizeProfile(profile)).filter(Boolean);
      if (!imported.length) throw new Error('empty');
      const merged = [...imported, ...state.profiles];
      const seen = new Set();
      state.profiles = merged.filter((profile) => {
        const key = profile.id || `${profile.name.toLowerCase()}|${profile.servers.map((item) => item.address.toLowerCase()).join(',')}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }).slice(0, PROFILE_LIMIT);
      const saved = saveProfiles();
      renderProfiles();
      if (saved) setNotice('profileStatus', tr('profileImportSuccess', { count: imported.length }));
    } catch {
      setNotice('profileStatus', tr('profileInvalid'), true);
    }
  }

  async function requestJson(url, body, timeoutMs = 30_000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body || {}),
        cache: 'no-store',
        signal: controller.signal,
      });
      let data = {};
      try { data = await response.json(); } catch { /* The local API may have stopped unexpectedly. */ }
      if (!response.ok) throw new Error(app.translateBackendError?.(data.error) || data.error || tr('actionFailed'));
      return data;
    } catch (error) {
      if (controller.signal.aborted) throw new Error(tr('requestTimeout'));
      throw new Error(error.message || tr('actionFailed'));
    } finally {
      clearTimeout(timer);
    }
  }

  async function requestGetJson(url, timeoutMs = 10_000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { cache: 'no-store', signal: controller.signal });
      let data = {};
      try { data = await response.json(); } catch { /* The local API may be stopping. */ }
      if (!response.ok) throw new Error(app.translateBackendError?.(data.error) || data.error || tr('actionFailed'));
      return data;
    } catch (error) {
      if (controller.signal.aborted) throw new Error(tr('requestTimeout'));
      throw new Error(error.message || tr('actionFailed'));
    } finally {
      clearTimeout(timer);
    }
  }

  async function requestSpeedTestStream(body, onProgress, timeoutMs = 180_000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch('/api/speed-test/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'text/event-stream' },
        body: JSON.stringify(body || {}),
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!response.ok) {
        let data = {};
        try { data = await response.json(); } catch { /* The API may have returned a non-JSON error. */ }
        throw new Error(app.translateBackendError?.(data.error) || data.error || tr('actionFailed'));
      }
      if (!response.body?.getReader) throw new Error(tr('actionFailed'));
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let result = null;
      const parseEvent = (block) => {
        const data = block.split(/\r?\n/)
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trimStart())
          .join('\n');
        if (!data) return;
        const event = JSON.parse(data);
        if (event.type === 'progress') {
          try { onProgress?.(event); } catch { /* UI progress must not interrupt the test. */ }
        } else if (event.type === 'result') {
          result = event.result;
        } else if (event.type === 'error') {
          throw new Error(app.translateBackendError?.(event.error) || event.error || tr('actionFailed'));
        }
      };
      while (true) {
        const { done, value } = await reader.read();
        buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
        const blocks = buffer.split(/\r?\n\r?\n/);
        buffer = blocks.pop() || '';
        for (const block of blocks) parseEvent(block);
        if (done) break;
      }
      if (buffer.trim()) parseEvent(buffer);
      if (!result) throw new Error(tr('actionFailed'));
      return result;
    } catch (error) {
      if (controller.signal.aborted) throw new Error(tr('requestTimeout'));
      throw new Error(error.message || tr('actionFailed'));
    } finally {
      clearTimeout(timer);
    }
  }

  async function requestPingLabStream(body, timeoutMs, onProgress) {
    const controller = new AbortController();
    state.pingLab.controller = controller;
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch('/api/ping-lab/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'text/event-stream' },
        body: JSON.stringify(body || {}),
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!response.ok) {
        let data = {};
        try { data = await response.json(); } catch { /* The API may have returned an error response. */ }
        throw new Error(data.error || tr('actionFailed'));
      }
      if (!response.body?.getReader) throw new Error(tr('actionFailed'));
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let result = null;
      const parseEvent = (block) => {
        const data = block.split(/\r?\n/).filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trimStart()).join('\n');
        if (!data) return;
        const event = JSON.parse(data);
        if (event.type === 'sample') handlePingLabSample(event);
        else if (event.type === 'progress') onProgress?.(event);
        else if (event.type === 'result') result = event.result;
        else if (event.type === 'error') throw new Error(event.error || tr('actionFailed'));
      };
      while (true) {
        const { done, value } = await reader.read();
        buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
        const blocks = buffer.split(/\r?\n\r?\n/);
        buffer = blocks.pop() || '';
        for (const block of blocks) parseEvent(block);
        if (done) break;
      }
      if (buffer.trim()) parseEvent(buffer);
      if (!result && !controller.signal.aborted) throw new Error(tr('actionFailed'));
      return result;
    } catch (error) {
      if (controller.signal.aborted) throw new Error('PING_LAB_CANCELLED');
      throw new Error(error.message || tr('actionFailed'));
    } finally {
      clearTimeout(timer);
      if (state.pingLab.controller === controller) state.pingLab.controller = null;
    }
  }

  function setButtonBusy(button, busy, busyText) {
    if (!button) return;
    if (busy) {
      button.dataset.originalLabel = button.textContent;
      button.disabled = true;
      button.textContent = busyText;
    } else {
      button.disabled = false;
      if (button.dataset.originalLabel) button.textContent = button.dataset.originalLabel;
      delete button.dataset.originalLabel;
    }
  }

  function secureEndpointStatus(metric) {
    if (!metric?.supported) return { text: tr('notSupported'), className: 'is-muted' };
    if (!metric.tested) return { text: tr('notChecked'), className: 'is-muted' };
    if (!metric.responded) return { text: metric.errorCode || tr('noDnsReply'), className: 'is-bad' };
    if (metric.truncated) return { text: `${number(metric.ms)} ms · ${tr('secureTruncated')}`, className: 'is-warn' };
    return {
      text: `${number(metric.ms)} ms · ${metric.rcodeName || 'DNS'}`,
      className: metric.rcode === 0 ? 'is-good' : 'is-warn',
    };
  }

  function certificateStatus(certificate) {
    if (!certificate) return tr('certUnknown');
    const validity = certificate.valid ? tr('certValid') : tr('certInvalid');
    if (certificate.expired) return `${tr('certExpired')} · ${certificate.validTo ? dateTime(certificate.validTo) : ''}`;
    if (certificate.validTo && Number.isFinite(certificate.daysRemaining)) {
      return `${validity} · ${tr('certExpires', { date: dateTime(certificate.validTo), days: certificate.daysRemaining })}`;
    }
    return `${validity}${certificate.error ? ` · ${certificate.error}` : ` · ${tr('certUnknown')}`}`;
  }

  function certificateDetailsMarkup(certificate) {
    if (!certificate) return `<span class="advanced-certificate">${h(tr('certUnknown'))}</span>`;
    const sans = Array.isArray(certificate.subjectAltNames) ? certificate.subjectAltNames : [];
    const chain = Array.isArray(certificate.chain) ? certificate.chain.slice(0, 10) : [];
    const chainValid = certificate.chainValid ?? certificate.valid;
    const hostText = certificate.hostnameValid === null || certificate.hostnameValid === undefined
      ? ''
      : `${certificate.hostnameValid ? tr('certHostMatch') : tr('certHostMismatch')}${certificate.hostname ? ` · ${certificate.hostname}` : ''}`;
    const errors = [certificate.authorizationError, certificate.hostnameError, certificate.error]
      .filter((value, index, values) => value && values.indexOf(value) === index);
    return `<details class="advanced-certificate-details"><summary class="advanced-certificate ${certificate.valid ? 'is-good' : 'is-warn'}">${h(certificateStatus(certificate))}</summary><div class="advanced-certificate-expanded"><span><b>${h(tr('certChainTrusted'))}:</b> ${h(chainValid ? tr('yes') : tr('no'))}</span>${hostText ? `<span><b>${h(certificate.hostnameValid ? tr('certHostMatch') : tr('certHostMismatch'))}:</b> ${h(certificate.hostname || '')}</span>` : ''}<span><b>${h(tr('certIssuer'))}:</b> ${h(certificate.issuer || '—')}</span><span><b>${h(tr('certSubject'))}:</b> ${h(certificate.subject || '—')}</span><span><b>${h(tr('certSan'))}:</b> ${h(sans.join(', ') || tr('certNoSans'))}</span>${certificate.fingerprint256 ? `<span><b>${h(tr('certFingerprint'))}:</b> <code>${h(certificate.fingerprint256)}</code></span>` : ''}${chain.length ? `<span><b>${h(tr('domainLabCertificateDetails'))}:</b> ${h(chain.map((item) => item.subject || item.issuer || '—').join(' → '))}</span>` : ''}${errors.length ? `<span class="is-bad"><b>${h(tr('domainLabStatus'))}:</b> ${h(errors.join(' · '))}</span>` : ''}</div></details>`;
  }

  function renderSecureResults() {
    const container = $('#secureDnsResults');
    if (!container) return;
    if (!state.secureResult) {
      container.innerHTML = '';
      return;
    }
    const providerNames = new Map(app.getProviders().map((provider) => [provider.id, nameForProvider(provider)]));
    const rows = (state.secureResult.providers || []).map((provider) => {
      const doh = secureEndpointStatus(provider.doh);
      const dot = secureEndpointStatus(provider.dot);
      const dohCertificate = provider.doh?.certificate;
      const dotCertificate = provider.dot?.certificate;
      return `<tr>
        <td>${h(providerNames.get(provider.providerId) || provider.name)}</td>
        <td><span class="advanced-badge ${doh.className}">${h(doh.text)}</span></td>
        <td>${certificateDetailsMarkup(dohCertificate)}</td>
        <td><span class="advanced-badge ${dot.className}">${h(dot.text)}</span></td>
        <td>${certificateDetailsMarkup(dotCertificate)}</td>
      </tr>`;
    }).join('');
    container.innerHTML = `<table class="advanced-table"><thead><tr><th>${h(tr('providerColumn'))}</th><th>${h(tr('dohColumn'))}</th><th>${h(tr('dohCertColumn'))}</th><th>${h(tr('dotColumn'))}</th><th>${h(tr('dotCertColumn'))}</th></tr></thead><tbody>${rows || `<tr><td colspan="5" class="advanced-empty-cell">${h(tr('secureInitial'))}</td></tr>`}</tbody></table>`;
  }

  async function runSecureDnsTest(button) {
    const ids = $$('[data-secure-provider]:checked').map((input) => input.dataset.secureProvider);
    if (!ids.length) {
      setNotice('secureDnsStatus', tr('secureInitial'), true);
      return;
    }
    const settings = app.getSettings();
    const domain = $('#secureDnsDomain')?.value.trim() || settings.domain || 'example.com';
    const recordType = $('#secureDnsRecordType')?.value || settings.recordType || 'A';
    setButtonBusy(button, true, tr('secureLoading'));
    setNotice('secureDnsStatus', tr('secureLoading'));
    try {
      state.secureResult = await requestJson('/api/secure-dns-test', {
        providerIds: ids,
        domain,
        recordType,
        timeoutMs: settings.timeoutMs,
      }, 45_000);
      renderSecureResults();
      setNotice('secureDnsStatus', `${tr('secureTitle')} · ${dateTime(state.secureResult.checkedAt)}`);
    } catch (error) {
      setNotice('secureDnsStatus', error.message || tr('actionFailed'), true);
    } finally {
      setButtonBusy(button, false);
    }
  }

  function renderDnssecResults() {
    const container = $('#dnssecResults');
    if (!container) return;
    const data = state.dnssecResult;
    if (!data) {
      container.innerHTML = '';
      return;
    }
    const cards = [
      [tr('dnssecSelectedDomain'), `${tr('dnssecAdFlag')}: ${data.selectedDomain?.authenticatedData ? tr('yes') : tr('no')}${data.selectedDomain?.truncated ? ` · ${tr('secureTruncated')}` : ''}`, `${data.selectedDomain?.rcodeName || '—'} · ${data.selectedDomain?.answerCount ?? 0}`],
      [tr('dnssecSignedControl'), `${tr('dnssecAdFlag')}: ${data.secureControl?.authenticatedData ? tr('yes') : tr('no')}`, data.secureControl?.error || (data.secureControl?.responded ? 'NOERROR' : tr('noDnsReply'))],
      [tr('dnssecBogusControl'), data.bogusControl?.rejected ? tr('dnssecRejected') : tr('dnssecNotRejected'), data.bogusControl?.rcodeName || data.bogusControl?.error || '—'],
    ];
    container.innerHTML = `<div class="advanced-result-banner ${data.resolverValidatesDnssec ? 'is-good' : 'is-warn'}"><strong>${h(data.resolverValidatesDnssec ? tr('dnssecResolverValidates') : tr('dnssecResolverNotValidated'))}</strong><small>${h(data.resolver || 'Cloudflare DoH')} · ${h(dateTime(data.checkedAt))}</small></div>${cards.map(([title, value, detail]) => `<article class="advanced-result-card"><span>${h(title)}</span><strong>${h(value)}</strong><small>${h(detail)}</small></article>`).join('')}`;
  }

  async function runDnssecTest(button) {
    const settings = app.getSettings();
    const domain = $('#secureDnsDomain')?.value.trim() || settings.domain || 'example.com';
    const recordType = $('#secureDnsRecordType')?.value || settings.recordType || 'A';
    setButtonBusy(button, true, tr('dnssecLoading'));
    setNotice('dnssecStatus', tr('dnssecLoading'));
    try {
      state.dnssecResult = await requestJson('/api/dnssec-test', { domain, recordType, timeoutMs: settings.timeoutMs }, 25_000);
      renderDnssecResults();
      setNotice('dnssecStatus', `${tr('dnssecTitle')} · ${dateTime(state.dnssecResult.checkedAt)}`);
    } catch (error) {
      setNotice('dnssecStatus', error.message || tr('actionFailed'), true);
    } finally {
      setButtonBusy(button, false);
    }
  }

  function renderDomainToolDefaults() {
    const form = state.domainTools.form;
    const settings = app.getSettings();
    if (!form.domain) {
      form.domain = settings.domain || 'example.com';
      if (['A', 'AAAA', 'MX', 'TXT', 'NS', 'SOA', 'CAA', 'DS', 'DNSKEY', 'TLSA'].includes(settings.recordType)) form.recordType = settings.recordType;
    }
    if (!form.axfrDomain) form.axfrDomain = form.domain;
    const values = {
      domainAuditDomain: form.domain,
      domainAuditRecordType: form.recordType,
      domainAuditSelector: form.dkimSelector,
      domainBootstrapHostname: form.bootstrapHostname,
      domainDoqHost: form.doqHost,
      domainLanResolvers: form.lanResolvers,
      domainVpnResolvers: form.vpnResolvers,
      domainFailoverResolvers: form.failoverResolvers,
      domainFailoverRecordType: form.failoverRecordType,
      domainAxfrDomain: form.axfrDomain,
      domainWatchInterval: state.domainTools.watch.intervalMinutes,
      domainWatchEnabled: state.domainTools.watch.enabled,
    };
    for (const [id, value] of Object.entries(values)) {
      const input = $(`#${id}`);
      if (!input) continue;
      if (input.type === 'checkbox') input.checked = Boolean(value);
      else input.value = String(value ?? '');
    }
    const confirm = $('#domainAxfrConfirmed');
    const axfrButton = $('[data-action="domain-axfr"]');
    if (axfrButton) axfrButton.disabled = !confirm?.checked;
  }

  function domainCard(title, summary, body, tone = 'is-muted') {
    return `<details class="advanced-domain-card"><summary><strong>${h(title)}</strong><span class="advanced-badge ${tone}">${h(summary || tr('domainLabNoResult'))}</span></summary><div class="advanced-domain-card-body">${body || `<p>${h(tr('domainLabNoResult'))}</p>`}</div></details>`;
  }

  function domainList(values, empty = '—', limit = 12) {
    const items = (Array.isArray(values) ? values : []).filter((value) => value !== null && value !== undefined && value !== '').slice(0, limit);
    return items.length ? items.map((value) => `<code>${h(typeof value === 'object' ? JSON.stringify(value) : value)}</code>`).join(' ') : h(empty);
  }

  function renderDelegationChain(data) {
    const steps = Array.isArray(data?.steps) ? data.steps.slice(0, 16) : [];
    if (!steps.length) return `<p>${h(tr('domainLabNoResult'))}</p>`;
    const rows = steps.map((step, index) => {
      const nameservers = (step.nameservers || []).slice(0, 8).map((server) => {
        const addresses = (server.addresses || []).slice(0, 3).join(', ') || tr('domainLabNoAddresses');
        return `${server.name || ''} (${addresses})`;
      });
      const title = step.level === 'recursive' ? tr('domainLabRecursive')
        : (step.level === 'root' ? tr('domainLabRoot')
          : (step.level === 'tld' ? tr('domainLabTld')
            : (step.level === 'parent-delegation' ? tr('domainLabParentDelegation')
              : (step.level === 'authoritative' ? tr('domainLabAuthoritativeZone') : step.level || tr('domainLabSource')))));
      const source = step.source ? `${tr('domainLabSource')}: ${step.source}` : '';
      const status = step.responseCode || (step.delegated ? tr('domainLabAvailable') : step.errorCode || tr('domainLabUnknown'));
      const tone = step.level === 'recursive' || step.delegated || step.level === 'root' ? 'is-good' : (step.errorCode ? 'is-warn' : 'is-muted');
      const answer = Array.isArray(step.answers) && step.answers.length
        ? `<small>${h(tr('domainLabAnswer'))}: ${domainList(step.answers.map((record) => `${record.type} ${record.data} · TTL ${record.ttl ?? '—'}`))}</small>`
        : '';
      return `<li class="advanced-domain-chain-step ${tone}"><span class="advanced-domain-chain-index">${index + 1}</span><div><strong>${h(title)} · ${h(step.zone || '')}</strong><span>${h(status)}</span>${step.queriedFrom ? `<small>${h(step.queriedFrom)}</small>` : ''}${nameservers.length ? `<small>NS: ${h(nameservers.join(' · '))}</small>` : ''}${source ? `<small>${h(source)}</small>` : ''}${answer}${step.errorCode && !step.delegated ? `<small>${h(step.errorCode)}</small>` : ''}</div></li>`;
    }).join('');
    const answers = (data.authoritativeAnswers || []).slice(0, 4).map((server) => `<li><b>${h(server.serverAddress || '—')}</b> · ${h(server.rcode || server.errorCode || tr('domainLabUnknown'))} · AA=${h(server.authoritative ? '1' : '0')}<br>${domainList((server.answers || []).map((record) => `${record.type} ${record.data}`), tr('domainLabNoResult'))}</li>`).join('');
    return `<ol class="advanced-domain-chain">${rows}</ol>${data.truncated ? `<p class="advanced-info-note">${h(tr('domainLabChainTruncated'))}</p>` : ''}<h5>${h(tr('domainLabAnswer'))}</h5>${answers ? `<ul class="advanced-domain-plain-list">${answers}</ul>` : `<p>${h(tr('domainLabNoResult'))}</p>`}<p class="advanced-info-note">${h(data.note || '')}</p>`;
  }

  function renderDnssecChain(data) {
    const chain = Array.isArray(data?.chain) ? data.chain : [];
    if (!chain.length) return `<p>${h(data?.error || tr('domainLabNoDnssecResult'))}</p>`;
    const failedIndex = Number.isInteger(data.failurePoint?.index) ? data.failurePoint.index : -1;
    const rows = chain.map((zone, index) => {
      const tone = zone.status === 'secure' ? 'is-good' : (zone.status === 'unsigned-delegation' ? 'is-warn' : 'is-bad');
      const status = zone.status === 'secure' ? tr('domainLabDnssecValidated') : (zone.status === 'unsigned-delegation' ? tr('domainLabDnssecUnsigned') : tr('domainLabDnssecIssue'));
      const ds = (zone.ds || []).map((record) => record.data).slice(0, 4);
      const keys = (zone.dnskey || []).map((record) => record.data).slice(0, 3);
      const signatures = [...(zone.dsRrsig || []), ...(zone.dnskeyRrsig || [])].map((record) => record.type).slice(0, 6);
      const issue = zone.issue || zone.dsErrorCode || zone.dnskeyErrorCode || '';
      return `<details class="advanced-domain-dnssec-step ${tone}"${index === failedIndex ? ' open' : ''}><summary><strong>${h(zone.zone || '.')}</strong><span class="advanced-badge ${tone}">${h(status)}</span><small>AD: DS ${h(zone.dsAuthenticatedData ? '1' : '0')} · DNSKEY ${h(zone.dnskeyAuthenticatedData ? '1' : '0')}</small></summary><div><b>DS</b><p>${domainList(ds, '—', 4)}</p><b>DNSKEY</b><p>${domainList(keys, '—', 3)}</p><small>RRSIG: ${h(signatures.join(', ') || '—')}</small>${issue ? `<small class="advanced-domain-issue">${h(issue)}</small>` : ''}</div></details>`;
    }).join('');
    const failure = data.failurePoint
      ? `<p class="advanced-result-banner is-warn"><strong>${h(tr('domainLabDnssecAt', { zone: data.failurePoint.zone || '—' }))}</strong><small>${h(data.failurePoint.reason || data.failurePoint.status || '')}</small></p>`
      : `<p class="advanced-result-banner ${data.dnssecValidatedByResolver ? 'is-good' : 'is-warn'}"><strong>${h(data.dnssecValidatedByResolver ? tr('domainLabDnssecValidated') : tr('domainLabDnssecIssue'))}</strong></p>`;
    return `${failure}${data.truncated ? `<p class="advanced-info-note">${h(tr('domainLabChainTruncated'))}</p>` : ''}<div class="advanced-domain-dnssec-chain">${rows}</div><p class="advanced-info-note">${h(data.note || '')}</p>`;
  }

  function resolverRecordText(record, type) {
    const value = record?.[type];
    if (Array.isArray(value)) return value.join(', ') || tr('domainLabNoResult');
    if (value?.errorCode) return value.errorCode;
    if (Array.isArray(value?.answers)) return value.answers.join(', ') || value.rcode || tr('domainLabNoResult');
    return tr('domainLabNoResult');
  }

  function renderResolverViews(data) {
    const views = data?.views || {};
    const rows = [];
    const add = (label, result) => rows.push(`<tr><td>${h(label)}</td><td>${h(resolverRecordText(result, 'A'))}</td><td>${h(resolverRecordText(result, 'AAAA'))}</td></tr>`);
    add(tr('domainLabSystemResolver'), views.system);
    for (const [address, result] of Object.entries(views.configured || {})) add(`${tr('domainLabConfiguredResolver')} · ${address}`, result);
    for (const [address, result] of Object.entries(views.lan || {})) add(`${tr('domainLabLanResolver')} · ${address}`, result);
    for (const [address, result] of Object.entries(views.vpn || {})) add(`${tr('domainLabVpnResolver')} · ${address}`, result);
    add(tr('domainLabCloudflare'), views.cloudflare);
    add(tr('domainLabGoogle'), views.google);
    const split = data?.splitHorizon || {};
    const geo = data?.geoSensitive || {};
    const differences = (split.differences || []).map((item) => `${item.kind}${item.address ? ` · ${item.address}` : ''} ${item.type}`).join(', ');
    return `<p><span class="advanced-badge ${split.detected ? 'is-warn' : 'is-muted'}">${h(`${tr('domainLabSplit')}: ${split.detected ? tr('domainLabPotential') : tr('domainLabNo')}`)}</span> <span class="advanced-badge ${geo.possible ? 'is-warn' : 'is-muted'}">${h(`${tr('domainLabGeo')}: ${geo.possible ? tr('domainLabPotential') : tr('domainLabNo')}`)}</span> <span class="advanced-badge ${split.nonPublicAddressAnswers ? 'is-warn' : 'is-muted'}">${h(`${tr('domainLabNonPublicAnswers')}: ${split.nonPublicAddressAnswers ? tr('domainLabYes') : tr('domainLabNo')}`)}</span></p>${differences ? `<p><b>${h(tr('domainLabStatus'))}:</b> ${h(differences)}</p>` : ''}<div class="advanced-table-scroll"><table class="advanced-table advanced-domain-table"><thead><tr><th>${h(tr('domainLabResolver'))}</th><th>A</th><th>AAAA</th></tr></thead><tbody>${rows.join('')}</tbody></table></div><p>${h(split.note || '')}</p><p>${h(geo.note || '')}</p>`;
  }

  function renderDomainAudit() {
    const container = $('#domainAuditResults');
    if (!container) return;
    const data = state.domainTools.audit;
    if (!data) { container.innerHTML = ''; return; }
    const ecs = data.ecsLeak || {};
    const quic = data.quicTransports || {};
    const bootstrap = data.bootstrap || {};
    const nat64 = data.nat64 || {};
    const authority = data.authoritativeConsistency || {};
    const wildcard = data.wildcard || {};
    const cname = data.cnameChain || {};
    const negative = data.negativeCaching || {};
    const mail = data.emailSecurity?.records || {};
    const delegation = data.delegation || {};
    const toolStatus = (entry, goodKey = 'detected') => entry?.errorCode ? entry.errorCode : (entry?.[goodKey] ? tr('domainLabPotential') : tr('domainLabNo'));
    const transportText = (entry) => entry?.reachable ? `${tr('domainLabAvailable')}${entry.httpVersion ? ` · HTTP/${entry.httpVersion}` : ''}`
      : entry?.supported ? (entry.tested ? `${tr('domainLabUnavailable')} · ${entry.errorCode || 'no reply'}` : tr('domainLabUnknown'))
        : tr('domainLabUnsupported');
    const mailLine = (label, entry) => {
      const status = entry?.errorCode || !['NOERROR', 'NXDOMAIN'].includes(entry?.status) ? tr('domainLabUnknown') : (entry.present ? tr('domainLabYes') : tr('domainLabNo'));
      return `<li><b>${h(label)}:</b> ${h(status)}${entry?.value ? ` · ${h(entry.value)}` : ''}${entry?.errorCode ? ` · ${h(entry.errorCode)}` : ''}</li>`;
    };
    const mx = Array.isArray(mail.mx) ? mail.mx : [];
    const mxStatus = mail.mxStatus?.errorCode ? tr('domainLabUnknown')
      : (['NOERROR', 'NXDOMAIN'].includes(mail.mxStatus?.status) ? (mx.length ? tr('domainLabYes') : tr('domainLabNo')) : tr('domainLabUnknown'));
    const dane = mail.dane?.records || [];
    const daneValidation = mail.dane?.present
      ? (mail.dane?.dnssecValidated ? tr('domainLabDnssecValidated') : tr('domainLabDnssecIssue'))
      : (mail.dane?.status === 'no-mx' ? tr('domainLabNo') : (mail.dane?.status || tr('domainLabUnknown')));
    const authorityRows = (authority.nameservers || []).slice(0, 8).map((server) => `<tr><td>${h(server.name || '—')}</td><td>${h(server.address || '—')}</td><td>${h(server.ns?.rcode || server.ns?.errorCode || '—')} · AA=${h(server.ns?.authoritative ? '1' : '0')}</td><td>${h(server.soa?.answers?.find((record) => record.type === 'SOA')?.data || server.soa?.rcode || server.soa?.errorCode || '—')}</td></tr>`).join('');
    const cnameRows = (cname.chain || []).map((step, index) => `<li class="${index === cname.loopStartIndex ? 'is-bad' : ''}"><code>${h(step.name || '—')}</code>${step.cname ? ` → <code>${h(step.cname)}</code>` : ` · ${h(step.status || '—')}`}${Number.isFinite(step.ttl) ? ` · TTL ${h(step.ttl)}` : ''}</li>`).join('');
    const cards = [
      domainCard(tr('domainLabEcs'), ecs.clientSubnet ? `${tr('domainLabPotential')} · ${ecs.clientSubnet}` : (ecs.status || tr('domainLabUnknown')), `<p>${h(ecs.note || '')}</p><small>${h(ecs.rawText || '')}</small>`, ecs.clientSubnet ? 'is-warn' : 'is-muted'),
      domainCard(tr('domainLabQuic'), `DoQ ${transportText(quic.doq)} · DoH/H3 ${transportText(quic.dohHttp3)}`, `<p>DoQ: ${h(quic.doq?.reason || quic.doq?.output || tr('domainLabNoResult'))}</p><p>DoH: ${h(quic.dohHttp3?.reason || `${quic.dohHttp3?.protocol || ''} · ${quic.dohHttp3?.httpVersion || ''}`)}</p>`, quic.doq?.reachable || quic.dohHttp3?.reachable ? 'is-good' : 'is-muted'),
      domainCard(tr('domainLabBootstrapCard'), `${bootstrap.status || tr('domainLabUnknown')} · ${bootstrap.possibleLoop ? tr('domainLabPotential') : tr('domainLabNo')}`, `<p>IPs: ${domainList(bootstrap.resolvedAddresses, tr('domainLabNoAddresses'))}</p><p>${h(bootstrap.note || bootstrap.errorCode || '')}</p>`, bootstrap.possibleLoop ? 'is-warn' : 'is-muted'),
      domainCard(tr('domainLabNat64'), `${nat64.status || tr('domainLabUnknown')} · ${nat64.prefix || tr('domainLabNoResult')}`, `<p>${h(tr('domainLabSynthesis'))}: ${h(nat64.ipv4OnlyAaaaSynthesized ? tr('domainLabYes') : tr('domainLabNo'))}</p><p>A: ${domainList(nat64.aAnswers, tr('domainLabNoResult'))}</p><p>AAAA: ${domainList(nat64.answers, tr('domainLabNoResult'))}</p><p>${h(nat64.note || nat64.errorCode || '')}</p>`, nat64.detected ? 'is-good' : 'is-muted'),
      domainCard(tr('domainLabSplit'), `${data.resolverViews?.splitHorizon?.detected ? tr('domainLabPotential') : tr('domainLabNo')} · ${data.resolverViews?.geoSensitive?.possible ? tr('domainLabPotential') : tr('domainLabNo')}`, renderResolverViews(data.resolverViews), data.resolverViews?.splitHorizon?.detected ? 'is-warn' : 'is-muted'),
      domainCard(tr('domainLabAuthoritative'), `${authority.status || tr('domainLabUnknown')} · NS diff=${authority.inconsistentNs ? tr('domainLabYes') : tr('domainLabNo')} · SOA serial diff=${authority.inconsistentSerial ? tr('domainLabYes') : tr('domainLabNo')} · lame=${authority.lameDelegationSuspected ? tr('domainLabPotential') : tr('domainLabNo')}`, `<div class="advanced-table-scroll"><table class="advanced-table advanced-domain-table"><thead><tr><th>NS</th><th>IP</th><th>${h(tr('domainLabNsResult'))}</th><th>SOA</th></tr></thead><tbody>${authorityRows || `<tr><td colspan="4">${h(tr('domainLabNoResult'))}</td></tr>`}</tbody></table></div><p>${h(authority.note || '')}</p>`, authority.lameDelegationSuspected || authority.inconsistentNs || authority.inconsistentSerial ? 'is-warn' : 'is-muted'),
      domainCard(tr('domainLabWildcard'), wildcard.status || tr('domainLabUnknown'), `<p>Wildcard: ${h(wildcard.wildcardLikely ? tr('domainLabYes') : tr('domainLabNo'))} · synthetic NXDOMAIN: ${h(wildcard.syntheticNxdomainSuspected ? tr('domainLabPotential') : tr('domainLabNo'))}</p><p>.invalid reference: ${h(wildcard.nxdomainReference?.rcode || '—')} · ${domainList(wildcard.nxdomainReference?.answers, tr('domainLabNoResult'), 4)}</p><ul class="advanced-domain-plain-list">${(wildcard.probes || []).map((probe) => `<li>${h(probe.rcode || '—')} · A ${domainList(probe.a, '—', 4)} · AAAA ${domainList(probe.aaaa, '—', 4)}${probe.cname ? ` · CNAME ${h(probe.cname)}` : ''}</li>`).join('')}</ul><p>${h(wildcard.note || '')}</p>`, wildcard.wildcardLikely || wildcard.syntheticNxdomainSuspected ? 'is-warn' : 'is-muted'),
      domainCard(tr('domainLabCname'), cname.loopDetected ? `${tr('domainLabPotential')} · loop` : `${(cname.chain || []).length} hops${cname.truncated ? ' · truncated' : ''}`, `<ol class="advanced-domain-plain-list">${cnameRows || `<li>${h(tr('domainLabNoResult'))}</li>`}</ol>${cname.failure ? `<p>${h(cname.failure.errorCode || '')}</p>` : ''}`, cname.loopDetected ? 'is-bad' : (cname.truncated ? 'is-warn' : 'is-muted')),
      domainCard(tr('domainLabNegative'), `${negative.firstRcode || '—'} · TTL ${negative.firstNegativeTtlSeconds ?? '—'} → ${negative.secondNegativeTtlSeconds ?? '—'} s`, `<p>TTL difference: ${h(negative.ttlDeltaSeconds ?? '—')} s · decreased=${h(negative.cacheTtlDecreased ? tr('domainLabYes') : tr('domainLabNo'))}</p><p>serve-stale: ${h(negative.serveStaleEvidence || 'not tested')}</p><p>${h(negative.note || '')}</p>`, 'is-muted'),
      domainCard(tr('domainLabMail'), `SPF ${mail.spf?.present ? '✓' : '—'} · DKIM ${mail.dkim?.present ? '✓' : '—'} · DMARC ${mail.dmarc?.present ? '✓' : '—'}`, `<ul class="advanced-domain-plain-list">${mailLine('SPF', mail.spf)}${mailLine('DKIM', mail.dkim)}${mailLine('DMARC', mail.dmarc)}${mailLine('MTA-STS', mail.mtaSts)}${mailLine('TLS-RPT', mail.tlsRpt)}<li><b>MX:</b> ${h(mxStatus)} · ${domainList(mx.map((record) => record.data), tr('domainLabNoResult'))}</li><li><b>DANE/TLSA:</b> ${h(mail.dane?.status || tr('domainLabUnknown'))} · DNSSEC ${h(daneValidation)} · ${dane.length ? domainList(dane.map((record) => `${record.host} · ${record.data}`)) : tr('domainLabNoResult')}</li></ul><p>${h(data.emailSecurity?.note || '')}</p>`, 'is-muted'),
    ].join('');
    const delegationHtml = `<section class="advanced-domain-section"><h4>${h(tr('domainLabDelegation'))}</h4>${renderDelegationChain(delegation)}</section>`;
    const dnssecHtml = `<section class="advanced-domain-section"><h4>${h(tr('domainLabDnssecChain'))}</h4>${renderDnssecChain(data.dnssecChain)}</section>`;
    container.innerHTML = `<p class="advanced-domain-meta">${h(data.domain || '')} · ${h(data.recordType || 'A')} · ${h(dateTime(data.checkedAt))}</p>${delegationHtml}${dnssecHtml}<div class="advanced-domain-grid">${cards}</div>`;
  }

  function renderDomainEnvironment() {
    const container = $('#domainEnvironmentResults');
    if (!container) return;
    const data = state.domainTools.environment;
    if (!data) { container.innerHTML = ''; return; }
    const active = data.activeInterface || {};
    const vpn = (data.vpnInterfaces || []).map((item) => `${item.name || '—'} · ${item.kind || 'VPN'} · ${item.status || '—'}`).join(' · ') || tr('domainLabNoResult');
    const routes = (data.activeRouteKinds || []).join(', ') || tr('domainLabNoResult');
    const upstream = data.upstreamResolver?.name || data.upstreamResolver?.address || data.upstreamResolver || tr('domainLabUnknown');
    container.innerHTML = `<div class="advanced-domain-grid"><article class="advanced-domain-info-card"><b>${h(tr('domainLabSystemDns'))}</b><p>${domainList(data.configuredDnsServers, tr('domainLabNoResult'))}</p><small>${h(tr('domainLabLocalAddress'))}: ${h(data.dnsUsesLocalAddress ? tr('domainLabYes') : tr('domainLabNo'))}</small></article><article class="advanced-domain-info-card"><b>${h(tr('domainLabActiveInterface'))}</b><p>${h(`${active.name || '—'} · ${active.kind || '—'} · ${active.status || '—'}`)}</p><small>${h(tr('domainLabRouteKinds'))}: ${h(routes)}</small></article><article class="advanced-domain-info-card"><b>${h(tr('domainLabVpnInterfaces'))}</b><p>${h(vpn)}</p><small>${h(tr('domainLabVpnActive'))}: ${h(data.vpnLikelyActive ? tr('domainLabYes') : tr('domainLabUnknown'))}</small></article><article class="advanced-domain-info-card"><b>${h(tr('domainLabUpstream'))}</b><p>${h(typeof upstream === 'string' ? upstream : JSON.stringify(upstream))}</p></article></div><p class="advanced-info-note">${h(data.limitation || '')}</p>`;
  }

  function renderDomainFailover() {
    const container = $('#domainFailoverResults');
    if (!container) return;
    const data = state.domainTools.failover;
    if (!data) { container.innerHTML = ''; return; }
    const rows = (data.attempts || []).map((attempt, index) => `<tr><td>${index + 1}</td><td>${h(attempt.address || '—')}</td><td>${h(attempt.responded ? tr('domainLabAvailable') : tr('domainLabUnavailable'))}</td><td>${h(attempt.rcode || attempt.errorCode || '—')}</td><td>${h(number(attempt.elapsedMs))} ms</td></tr>`).join('');
    const summary = data.activeResolver
      ? tr('domainLabFailoverRecovery', { resolver: data.activeResolver, time: number(data.recoveryMs) })
      : tr('domainLabFailoverNone');
    container.innerHTML = `<div class="advanced-result-banner ${data.activeResolver ? (data.recoveredByFailover ? 'is-warn' : 'is-good') : 'is-bad'}"><strong>${h(summary)}</strong><small>${h(`${tr('domainLabRecoveryTime')}: ${number(data.recoveryMs)} ms · ${number(data.durationMs)} ms total`)}</small></div><div class="advanced-table-scroll"><table class="advanced-table advanced-domain-table"><thead><tr><th>#</th><th>Resolver</th><th>${h(tr('domainLabStatus'))}</th><th>${h(tr('domainLabRcodeError'))}</th><th>${h(tr('domainLabRtt'))}</th></tr></thead><tbody>${rows}</tbody></table></div><p>${h(data.note || '')}</p>`;
  }

  function renderDomainAxfr() {
    const container = $('#domainAxfrResults');
    if (!container) return;
    const data = state.domainTools.axfr;
    if (!data) { container.innerHTML = ''; return; }
    const summary = data.transferred ? tr('domainLabAxfrAllowed') : tr('domainLabAxfrDenied');
    const records = (data.records || []).slice(0, 24).map((record) => `<tr><td>${h(record.name || '—')}</td><td>${h(record.type || '—')}</td><td>${h(record.ttl ?? '—')}</td><td>${h(record.data || '—')}</td></tr>`).join('');
    container.innerHTML = `<div class="advanced-result-banner ${data.transferred ? 'is-warn' : 'is-muted'}"><strong>${h(summary)}</strong><small>${h(`${data.status || '—'} · ${data.recordCount ?? 0} ${tr('domainLabRecords')} · ${data.bytesReceived ?? 0} ${tr('domainLabBytes')} · ${data.serverAddress || ''}`)}</small></div>${records ? `<details class="advanced-domain-axfr-records"><summary>${h(tr('domainLabRecords'))} (${records ? Math.min((data.records || []).length, 24) : 0})</summary><div class="advanced-table-scroll"><table class="advanced-table advanced-domain-table"><thead><tr><th>${h(tr('domainLabOwner'))}</th><th>Type</th><th>TTL</th><th>Data</th></tr></thead><tbody>${records}</tbody></table></div></details>` : ''}`;
  }

  function renderDomainWatch() {
    const watch = state.domainTools.watch;
    const enabled = $('#domainWatchEnabled');
    const interval = $('#domainWatchInterval');
    if (enabled) enabled.checked = Boolean(watch.enabled);
    if (interval) interval.value = String(watch.intervalMinutes);
    const status = $('#domainWatchStatus');
    if (status) {
      const message = watch.running
        ? tr('domainLabWatchSnapshotting')
        : (watch.lastStatusKey ? tr(watch.lastStatusKey, watch.lastStatusValues || {})
          : (watch.enabled ? tr('domainLabWatchStatusOn', { time: watch.nextAt ? dateTime(watch.nextAt) : tr('domainLabWatchSnapshotting') }) : tr('domainLabWatchStatusOff')));
      const next = watch.enabled && !watch.running && watch.nextAt ? ` · ${tr('domainLabWatchStatusOn', { time: dateTime(watch.nextAt) })}` : '';
      status.textContent = `${message}${next}`;
      status.classList.toggle('is-error', Boolean(watch.lastStatusError));
    }
    const container = $('#domainWatchResults');
    if (!container) return;
    const events = watch.events.slice(-12).reverse();
    if (!events.length) { container.innerHTML = `<p class="advanced-empty-cell">${h(tr('domainLabNoChanges'))}</p>`; return; }
    const rows = events.map((event) => {
      const changeText = (event.changes || []).map((change) => `${change.type}: +${(change.added || []).length} / −${(change.removed || []).length}`).join(' · ');
      return `<tr><td>${h(dateTime(event.timestamp))}</td><td>${h(event.domain || '—')}</td><td>${h(changeText || '—')}</td></tr>`;
    }).join('');
    container.innerHTML = `<div class="advanced-table-scroll"><table class="advanced-table advanced-domain-table"><thead><tr><th>${h(tr('timeColumn'))}</th><th>${h(tr('domainLabDomain'))}</th><th>${h(tr('domainLabWatchEvent'))}</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  function renderDomainTools() {
    renderDomainAudit();
    renderDomainEnvironment();
    renderDomainFailover();
    renderDomainAxfr();
    renderDomainWatch();
  }

  function parseAddressInput(value, maximum) {
    return [...new Set(String(value || '').split(/[\s,;]+/).map((address) => address.trim()).filter(Boolean))].slice(0, maximum + 1);
  }

  async function runDomainAudit(button) {
    const form = state.domainTools.form;
    const settings = app.getSettings();
    const lanResolvers = parseAddressInput(form.lanResolvers, 4);
    const vpnResolvers = parseAddressInput(form.vpnResolvers, 4);
    if (lanResolvers.length > 4 || vpnResolvers.length > 4) {
      setNotice('domainAuditStatus', tr('domainLabResolverLimit'), true);
      return;
    }
    setButtonBusy(button, true, tr('domainLabLoading'));
    setNotice('domainAuditStatus', tr('domainLabLoading'));
    try {
      state.domainTools.audit = await requestJson('/api/domain-tools/audit', {
        domain: form.domain,
        recordType: form.recordType,
        dkimSelector: form.dkimSelector,
        bootstrapHostname: form.bootstrapHostname,
        doqHost: form.doqHost,
        lanResolvers,
        vpnResolvers,
        timeoutMs: clamp(Number(settings.timeoutMs), 500, 5000, 2500),
      }, 120_000);
      renderDomainAudit();
      setNotice('domainAuditStatus', `${tr('domainLabTitle')} · ${dateTime(state.domainTools.audit.checkedAt)}`);
    } catch (error) {
      setNotice('domainAuditStatus', error.message || tr('actionFailed'), true);
    } finally {
      setButtonBusy(button, false);
    }
  }

  async function runDomainFailover(button) {
    const form = state.domainTools.form;
    const resolvers = parseAddressInput(form.failoverResolvers, 8);
    if (!resolvers.length || resolvers.length > 8) {
      setNotice('domainFailoverStatus', tr('domainLabResolverLimit'), true);
      return;
    }
    setButtonBusy(button, true, tr('domainLabFailoverLoading'));
    setNotice('domainFailoverStatus', tr('domainLabFailoverLoading'));
    try {
      state.domainTools.failover = await requestJson('/api/domain-tools/failover', {
        domain: form.domain,
        recordType: form.failoverRecordType,
        resolvers,
        timeoutMs: Number(app.getSettings().timeoutMs) || 1500,
      }, 50_000);
      renderDomainFailover();
      setNotice('domainFailoverStatus', state.domainTools.failover.activeResolver
        ? tr('domainLabFailoverRecovery', { resolver: state.domainTools.failover.activeResolver, time: number(state.domainTools.failover.recoveryMs) })
        : tr('domainLabFailoverNone'), !state.domainTools.failover.activeResolver);
    } catch (error) {
      setNotice('domainFailoverStatus', error.message || tr('actionFailed'), true);
    } finally {
      setButtonBusy(button, false);
    }
  }

  async function runDomainAxfr(button) {
    const form = state.domainTools.form;
    if (!$('#domainAxfrConfirmed')?.checked) {
      setNotice('domainAxfrStatus', tr('domainLabAxfrNeedsConsent'), true);
      return;
    }
    setButtonBusy(button, true, tr('domainLabAxfrLoading'));
    setNotice('domainAxfrStatus', tr('domainLabAxfrLoading'));
    try {
      state.domainTools.axfr = await requestJson('/api/domain-tools/axfr', { domain: form.axfrDomain || form.domain, confirmed: true }, 15_000);
      renderDomainAxfr();
      setNotice('domainAxfrStatus', state.domainTools.axfr.transferred ? tr('domainLabAxfrAllowed') : tr('domainLabAxfrDenied'), !state.domainTools.axfr.transferred);
    } catch (error) {
      setNotice('domainAxfrStatus', error.message || tr('actionFailed'), true);
    } finally {
      setButtonBusy(button, false);
      if (button) button.disabled = !$('#domainAxfrConfirmed')?.checked;
    }
  }

  async function runDomainEnvironment(button) {
    setButtonBusy(button, true, tr('domainLabEnvironmentLoading'));
    setNotice('domainEnvironmentStatus', tr('domainLabEnvironmentLoading'));
    try {
      state.domainTools.environment = await requestGetJson('/api/dns-environment', 25_000);
      renderDomainEnvironment();
      setNotice('domainEnvironmentStatus', `${tr('domainLabEnvironmentTitle')} · ${dateTime(state.domainTools.environment.checkedAt)}`);
    } catch (error) {
      setNotice('domainEnvironmentStatus', tr('domainLabEnvironmentError', { error: error.message || tr('actionFailed') }), true);
    } finally {
      setButtonBusy(button, false);
    }
  }

  function isUsableDnsSnapshot(snapshot, type) {
    if (!Array.isArray(snapshot?.records?.[type])) return false;
    const status = snapshot.statuses?.[type];
    return !status || (!status.errorCode && ['NOERROR', 'NXDOMAIN'].includes(status.rcodeName));
  }

  function compareBrowserDnsSnapshots(previous, current) {
    const changes = [];
    for (const type of ['A', 'AAAA', 'MX', 'NS', 'CAA']) {
      if (!isUsableDnsSnapshot(previous, type) || !isUsableDnsSnapshot(current, type)) continue;
      const keyOf = (record) => {
        const data = String(record.data || '').trim();
        return `${String(record.name || '').replace(/\.$/, '').toLowerCase()}|${['A', 'AAAA', 'MX', 'NS'].includes(type) ? data.toLowerCase() : data}`;
      };
      const oldMap = new Map(previous.records[type].map((record) => [keyOf(record), record]));
      const newMap = new Map(current.records[type].map((record) => [keyOf(record), record]));
      const added = [...newMap.entries()].filter(([key]) => !oldMap.has(key)).map(([, record]) => record);
      const removed = [...oldMap.entries()].filter(([key]) => !newMap.has(key)).map(([, record]) => record);
      if (added.length || removed.length) changes.push({ type, added: added.slice(0, 20), removed: removed.slice(0, 20), truncated: added.length > 20 || removed.length > 20 });
    }
    return changes;
  }

  function mergeMonitorSnapshot(previous, current) {
    if (!previous || previous.domain !== current.domain) return current;
    const merged = { ...current, records: { ...current.records }, statuses: { ...current.statuses } };
    for (const type of ['A', 'AAAA', 'MX', 'NS', 'CAA']) {
      if (!isUsableDnsSnapshot(current, type) && isUsableDnsSnapshot(previous, type)) {
        merged.records[type] = previous.records[type];
        merged.statuses[type] = previous.statuses?.[type] || { rcodeName: 'NOERROR', errorCode: null };
      }
    }
    return merged;
  }

  function notifyDnsChanges(event) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return false;
    try {
      const types = (event.changes || []).map((change) => change.type).join(', ');
      new Notification(tr('domainLabWatchEvent'), { body: `${event.domain}: ${types}`, tag: 'dns-pulse-domain-change' });
      return true;
    } catch { return false; }
  }

  function setDomainWatchStatus(key, values = {}, isError = false) {
    const watch = state.domainTools.watch;
    watch.lastStatusKey = key;
    watch.lastStatusValues = values;
    watch.lastStatusError = isError;
    saveDomainWatch();
    renderDomainWatch();
  }

  async function takeDomainSnapshot() {
    const watch = state.domainTools.watch;
    if (watch.running) return;
    const domain = String(state.domainTools.form.domain || '').trim();
    if (!domain) {
      setDomainWatchStatus('domainLabWatchStatusError', { error: tr('domainLabDomain') }, true);
      return;
    }
    watch.running = true;
    watch.lastStatusKey = 'domainLabWatchSnapshotting';
    watch.lastStatusValues = {};
    watch.lastStatusError = false;
    renderDomainWatch();
    try {
      const snapshot = await requestJson('/api/domain-tools/snapshot', {
        domain,
        types: ['A', 'AAAA', 'MX', 'NS', 'CAA'],
      }, 30_000);
      const previous = watch.domain === snapshot.domain ? watch.previousSnapshot : null;
      const changes = previous ? compareBrowserDnsSnapshots(previous, snapshot) : [];
      const baseline = mergeMonitorSnapshot(previous, snapshot);
      watch.domain = snapshot.domain;
      watch.previousSnapshot = baseline;
      state.domainTools.snapshot = snapshot;
      if (!previous) {
        watch.lastStatusKey = 'domainLabWatchBaseline';
        watch.lastStatusValues = {};
        watch.lastStatusError = false;
      } else if (changes.length) {
        const event = { timestamp: snapshot.checkedAt, domain: snapshot.domain, changes };
        watch.events = [...watch.events, event].slice(-100);
        notifyDnsChanges(event);
        watch.lastStatusKey = 'domainLabWatchChanged';
        watch.lastStatusValues = { count: changes.length };
        watch.lastStatusError = false;
      } else {
        watch.lastStatusKey = 'domainLabWatchUnchanged';
        watch.lastStatusValues = {};
        watch.lastStatusError = false;
      }
    } catch (error) {
      watch.lastStatusKey = 'domainLabWatchStatusError';
      watch.lastStatusValues = { error: error.message || tr('actionFailed') };
      watch.lastStatusError = true;
    } finally {
      watch.running = false;
      watch.nextAt = watch.enabled ? Date.now() + watch.intervalMinutes * 60_000 : null;
      saveDomainWatch();
      renderDomainWatch();
      armDomainWatch();
    }
  }

  function armDomainWatch() {
    clearTimeout(domainWatchTimer);
    domainWatchTimer = null;
    const watch = state.domainTools.watch;
    if (!watch.enabled) return;
    if (!Number.isFinite(watch.nextAt) || watch.nextAt <= 0) watch.nextAt = Date.now() + watch.intervalMinutes * 60_000;
    const delay = Math.max(1000, Math.min(2_147_000_000, watch.nextAt - Date.now()));
    domainWatchTimer = setTimeout(() => { takeDomainSnapshot(); }, delay);
  }

  function setDomainWatchEnabled(enabled) {
    const watch = state.domainTools.watch;
    watch.enabled = Boolean(enabled);
    if (watch.enabled) {
      watch.nextAt = Date.now();
      saveDomainWatch();
      renderDomainWatch();
      takeDomainSnapshot();
    } else {
      clearTimeout(domainWatchTimer);
      domainWatchTimer = null;
      watch.nextAt = null;
      saveDomainWatch();
      renderDomainWatch();
    }
  }

  async function requestDomainWatchNotifications() {
    if (!('Notification' in window)) {
      setDomainWatchStatus('domainLabWatchPermissionUnsupported', {}, true);
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      setDomainWatchStatus(permission === 'granted' ? 'domainLabWatchPermissionGranted'
        : (permission === 'denied' ? 'domainLabWatchPermissionDenied' : 'domainLabWatchPermissionDefault'), {}, permission === 'denied');
    } catch {
      setDomainWatchStatus('domainLabWatchPermissionDefault');
    }
  }

  function exportDomainWatchLog() {
    const output = {
      format: 'dns-pulse-dns-change-log',
      version: 1,
      exportedAt: new Date().toISOString(),
      events: state.domainTools.watch.events,
    };
    downloadTextFile(`dns-pulse-dns-changes-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(output, null, 2));
  }

  function redactExportString(value) {
    return String(value).slice(0, 4000)
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted email]')
      .replace(/\b(?:\d{1,3}\.){3}\d{1,3}(?:\/\d{1,2})?\b/g, '[redacted IP]')
      .replace(/(?<![0-9a-z])\[?[0-9a-f:.%]{2,}\]?(?![0-9a-z])/gi, (match) => /:/.test(match) ? '[redacted IP]' : match)
      .replace(/\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}\b/gi, '[redacted hostname]')
      .replace(/\b(?:[a-f0-9]{2}:){5}[a-f0-9]{2}\b/gi, '[redacted MAC]');
  }

  function anonymizeExportValue(value, key = '', depth = 0) {
    if (/^(?:domain|hostname|host|name|zone|target|resolver|address|ip|clientSubnet|queryName|interfaceName|interface|networkInterface|localAddresses|configuredDnsServers|systemDnsServers|matchingSystemDnsAddresses|doqHost|bootstrapHostname|serverAddress|lanResolvers|vpnResolvers)$/i.test(key)) return '[redacted]';
    if (value === null || value === undefined || typeof value === 'number' || typeof value === 'boolean') return value;
    if (typeof value === 'string') return redactExportString(value);
    if (depth >= 12) return '[truncated]';
    if (Array.isArray(value)) return value.slice(0, 500).map((item) => anonymizeExportValue(item, '', depth + 1));
    if (typeof value !== 'object') return String(value);
    const result = {};
    Object.entries(value).slice(0, 200).forEach(([originalKey, child], index) => {
      const sanitizedKey = redactExportString(originalKey);
      const keyIsIdentifier = sanitizedKey.includes('[redacted hostname]') || sanitizedKey.includes('[redacted IP]');
      const key = keyIsIdentifier ? `[redacted-key-${index + 1}]` : sanitizedKey.slice(0, 120);
      result[key] = anonymizeExportValue(child, originalKey, depth + 1);
    });
    return result;
  }

  function exportAnonymizedDiagnosticBundle() {
    const bundle = {
      format: 'dns-pulse-anonymized-diagnostics',
      version: 1,
      createdAt: new Date().toISOString(),
      redaction: { applied: true, uploaded: false, fields: ['domain/hostname', 'IPv4/IPv6', 'subnets', 'emails', 'MAC addresses', 'local interfaces'] },
      results: anonymizeExportValue({
        domainAudit: state.domainTools.audit,
        environment: state.domainTools.environment,
        failover: state.domainTools.failover,
        axfr: state.domainTools.axfr,
        dnsSnapshot: state.domainTools.snapshot,
        dnsChangeLog: state.domainTools.watch.events,
      }),
    };
    downloadTextFile(`dns-pulse-anonymized-diagnostics-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(bundle, null, 2));
    setNotice('domainWatchStatus', tr('domainLabExported'));
  }

  function isV4Address(address) { return IPV4_PATTERN.test(String(address || '')); }
  function isV6Address(address) { return String(address || '').includes(':'); }

  function buildFamilyTargets() {
    const providers = app.getProviders();
    const selectedProviderIds = new Set(app.getSelectedProviderIds());
    const providerV4 = new Set(providers.flatMap((provider) => provider.addresses.map((address) => address.toLowerCase())));
    const targets = [];
    const seen = new Set();
    const add = (name, address, family) => {
      const key = `${family}|${String(address).toLowerCase()}`;
      if (!address || seen.has(key) || targets.length >= FAMILY_TEST_SERVER_LIMIT) return;
      seen.add(key);
      targets.push({ name, address, family });
    };
    for (const server of app.getSelectedServers()) {
      if (isV6Address(server.address)) add(server.name, server.address, 6);
      else {
        add(server.name, server.address, 4);
        if (!isV4Address(server.address) && !providerV4.has(server.address.toLowerCase())) add(server.name, server.address, 6);
      }
    }
    for (const provider of providers) {
      if (!selectedProviderIds.has(provider.id)) continue;
      for (const address of provider.addressesV6 || []) add(nameForProvider(provider), address, 6);
    }
    return targets;
  }

  function formatFamilyMetric(metric, recordType) {
    if (!metric) return `<span class="advanced-family-value is-muted">—</span>`;
    if (!metric.responded) return `<span class="advanced-family-value is-bad">${h(metric.errorCode || tr('noDnsReply'))}</span>`;
    const records = (metric.answers || []).filter((answer) => answer.type === recordType).map((answer) => answer.data);
    const detail = `${metric.rcodeName || 'DNS'} · ${metric.transport === 'tcp' ? 'TCP/53' : 'UDP/53'} · ${number(metric.ms)} ms`;
    if (metric.truncated) return `<span class="advanced-family-value is-warn">${h(tr('secureTruncated'))}<small>${h(detail)}</small></span>`;
    if (!records.length) {
      const label = metric.rcode === 0 ? tr('noRecords') : (metric.rcodeName || tr('noDnsReply'));
      return `<span class="advanced-family-value ${metric.rcode === 0 ? 'is-muted' : 'is-warn'}">${h(label)}<small>${h(detail)}</small></span>`;
    }
    return `<span class="advanced-family-value is-good"><span>${records.map((record) => `<code>${h(record)}</code>`).join('')}</span><small>${h(detail)}</small></span>`;
  }

  function renderFamilyResults() {
    const container = $('#familyResults');
    if (!container) return;
    if (!state.familyResult) {
      container.innerHTML = '';
      return;
    }
    const renderGroup = (family) => {
      const rows = state.familyResult.results.filter((result) => result.family === family);
      const title = family === 4 ? tr('familyV4Title') : tr('familyV6Title');
      if (!rows.length) return `<section class="advanced-family-group"><h4>${h(title)}</h4><p class="advanced-empty-state">${h(tr('noFamilyServers'))}</p></section>`;
      return `<section class="advanced-family-group"><h4>${h(title)}</h4><div class="advanced-table-scroll"><table class="advanced-table"><thead><tr><th>${h(tr('resolverColumn'))}</th><th>${h(tr('aRecordsColumn'))}</th><th>${h(tr('aaaaRecordsColumn'))}</th></tr></thead><tbody>${rows.map((result) => {
        const address = result.ip || result.address;
        const name = `${result.name || 'DNS'} · ${address || '—'}`;
        if (result.error) return `<tr><td>${h(name)}</td><td colspan="2"><span class="advanced-family-value is-bad">${h(result.error)}</span></td></tr>`;
        return `<tr><td><strong>${h(name)}</strong></td><td>${formatFamilyMetric(result.a, 'A')}</td><td>${formatFamilyMetric(result.aaaa, 'AAAA')}</td></tr>`;
      }).join('')}</tbody></table></div></section>`;
    };
    container.innerHTML = `${renderGroup(4)}${renderGroup(6)}`;
  }

  async function runFamilyTest(button) {
    const servers = buildFamilyTargets();
    if (!servers.length) {
      setNotice('familyStatus', tr('noFamilyServers'), true);
      return;
    }
    const settings = app.getSettings();
    setButtonBusy(button, true, tr('familyLoading'));
    setNotice('familyStatus', `${tr('familyLoading')} · ${servers.length}`);
    try {
      state.familyResult = await requestJson('/api/address-family-test', { servers, settings }, 60_000);
      renderFamilyResults();
      setNotice('familyStatus', `${tr('familyTitle')} · ${dateTime(state.familyResult.checkedAt)}`);
    } catch (error) {
      setNotice('familyStatus', error.message || tr('actionFailed'), true);
    } finally {
      setButtonBusy(button, false);
    }
  }

  function renderRouteResults() {
    const container = $('#traceResults');
    if (!container) return;
    if (!state.routeResult) {
      container.innerHTML = '';
      return;
    }
    const data = state.routeResult;
    const title = `${data.command || ''}${data.durationMs != null ? ` · ${number(data.durationMs / 1000)} s` : ''}`;
    const output = data.address
      ? (data.available ? data.output : `${tr('traceUnavailable')}\n${data.output || ''}`)
      : `${tr('traceResolveFailed')}\n${data.output || ''}`;
    container.innerHTML = `<div class="advanced-trace-heading"><strong>${h(data.target || '')}</strong><small>${h(tr('traceResolved', { address: data.address || '—' }))}</small></div><div class="advanced-trace-meta">${h(title)}${data.error ? ` · ${h(data.error)}` : ''}</div><pre>${h(output || tr('traceUnavailable'))}</pre>`;
  }

  async function runRouteTrace(button) {
    const address = $('#advancedTraceAddress')?.value;
    if (!address) {
      setNotice('traceStatus', tr('noFamilyServers'), true);
      return;
    }
    setButtonBusy(button, true, tr('traceLoading'));
    setNotice('traceStatus', tr('traceLoading'));
    try {
      state.routeResult = await requestJson('/api/route-trace', { address }, 22_000);
      renderRouteResults();
      setNotice('traceStatus', `${tr('traceTitle')} · ${dateTime(new Date().toISOString())}`);
    } catch (error) {
      setNotice('traceStatus', error.message || tr('actionFailed'), true);
    } finally {
      setButtonBusy(button, false);
    }
  }

  function savePingLab() {
    return writeStorage(STORAGE.pingLab, {
      targets: state.pingLab.targets.slice(0, 4),
      events: state.pingLab.events.slice(-500),
      durationSec: state.pingLab.durationSec,
      family: state.pingLab.family,
      packetSize: state.pingLab.packetSize,
      sourceAddress: state.pingLab.sourceAddress,
      dontFragment: state.pingLab.dontFragment,
      includeRateLimit: state.pingLab.includeRateLimit,
      includeMtuSweep: state.pingLab.includeMtuSweep,
      includeTrace: state.pingLab.includeTrace,
      alertP95Ms: state.pingLab.alertP95Ms,
      alertLossPercent: state.pingLab.alertLossPercent,
    });
  }

  function renderSourceAddressOptions() {
    const render = (id, selected, allowedFamilies = null, disabled = false) => {
      const select = $(`#${id}`);
      if (!select) return;
      const addresses = state.localAddresses.filter((item) => !allowedFamilies || allowedFamilies.includes(Number(item.family)));
      const options = [`<option value="">${h(tr('speedSourceAuto'))}</option>`].concat(
        addresses.map((item) => `<option value="${h(item.address)}">${h(item.interfaceName)} · IPv${h(item.family)} · ${h(item.address)}</option>`),
      ).join('');
      select.innerHTML = options;
      select.value = addresses.some((item) => item.address === selected) ? selected : '';
      select.disabled = disabled || state.speedTestRunning && id === 'speedSourceAddress' || state.pingLab.running && id === 'pingSourceAddress';
    };
    const speedFamily = state.speedIpFamily === 'auto' ? null : [Number(state.speedIpFamily)];
    const pingFamily = ['4', '6'].includes(state.pingLab.family) ? [Number(state.pingLab.family)] : null;
    render('speedSourceAddress', state.speedSourceAddress, speedFamily);
    render('pingSourceAddress', state.pingLab.sourceAddress, pingFamily, state.pingLab.family === 'compare');
    if (state.speedSourceAddress && !state.localAddresses.some((item) => item.address === state.speedSourceAddress
      && (!speedFamily || speedFamily.includes(Number(item.family))))) {
      state.speedSourceAddress = '';
      saveSpeedOptions();
    }
    if (state.pingLab.sourceAddress && (state.pingLab.family === 'compare'
      || !state.localAddresses.some((item) => item.address === state.pingLab.sourceAddress
        && (!pingFamily || pingFamily.includes(Number(item.family)))))) {
      state.pingLab.sourceAddress = '';
      savePingLab();
    }
  }

  async function loadNetworkSources() {
    try {
      const profile = await requestGetJson('/api/network-profile', 12_000);
      state.localAddresses = Array.isArray(profile.localAddresses) ? profile.localAddresses.filter((item) => item && typeof item.address === 'string') : [];
      renderSourceAddressOptions();
    } catch {
      state.localAddresses = [];
      renderSourceAddressOptions();
    }
  }

  function getPingLabCatalog() {
    const systemTargets = Array.isArray(state.pingLab.catalog) ? state.pingLab.catalog : [];
    const selectedResolvers = (app.getSelectedServers?.() || []).map((server, index) => ({
      name: server.name || `Selected DNS ${index + 1}`,
      address: server.address,
      kind: 'selected-resolver',
    }));
    const targets = [...systemTargets, ...selectedResolvers];
    const seen = new Set();
    return targets.filter((target) => target && typeof target.address === 'string' && !seen.has(target.address) && seen.add(target.address));
  }

  function renderPingTargets() {
    const container = $('#pingTargetOptions');
    if (!container) return;
    const catalog = getPingLabCatalog();
    if (!catalog.length) {
      container.innerHTML = `<p class="advanced-empty-state">${h(tr('pingNoTargets'))}</p>`;
      return;
    }
    const selectedCount = state.pingLab.targets.length;
    container.innerHTML = catalog.map((target) => {
      const checked = state.pingLab.targets.includes(target.address);
      const disabled = state.pingLab.running || (!checked && selectedCount >= 4);
      return `<label class="advanced-ping-target"><input type="checkbox" data-ping-target="${h(target.address)}" ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}><span><strong>${h(target.name)}</strong><small>${h(target.address)} · ${h(target.kind || 'DNS')}</small></span></label>`;
    }).join('');
  }

  async function loadPingTargets() {
    const status = $('#pingLabStatus');
    if (status && !state.pingLab.running) status.textContent = tr('pingLoadingTargets');
    try {
      const response = await requestGetJson('/api/ping-lab/targets', 12_000);
      state.pingLab.catalog = Array.isArray(response.targets) ? response.targets.filter((item) => item && typeof item.address === 'string') : [];
      state.localAddresses = Array.isArray(response.localAddresses) ? response.localAddresses.filter((item) => item && typeof item.address === 'string') : state.localAddresses;
      const catalog = getPingLabCatalog();
      if (!state.pingLab.targets.length) {
        const preferred = [
          catalog.find((item) => item.kind === 'gateway'),
          catalog.find((item) => item.kind === 'system-dns'),
          catalog.find((item) => item.address === '1.1.1.1'),
          catalog.find((item) => item.kind === 'selected-resolver'),
        ].filter(Boolean);
        state.pingLab.targets = [...new Set(preferred.map((item) => item.address))].slice(0, 4);
      } else {
        const available = new Set(catalog.map((item) => item.address));
        state.pingLab.targets = state.pingLab.targets.filter((address) => available.has(address)).slice(0, 4);
      }
      renderPingTargets();
      renderSourceAddressOptions();
      renderPingLabControls();
      savePingLab();
      if (status && !state.pingLab.running) status.textContent = catalog.length ? `${catalog.length} ${tr('pingTargets')}` : tr('pingNoTargets');
    } catch (error) {
      if (status && !state.pingLab.running) status.textContent = error.message || tr('pingNoTargets');
      renderPingTargets();
    }
  }

  function renderPingLabControls() {
    const values = {
      pingDuration: state.pingLab.durationSec,
      pingFamily: state.pingLab.family,
      pingPacketSize: state.pingLab.packetSize,
      pingAlertP95: state.pingLab.alertP95Ms,
      pingAlertLoss: state.pingLab.alertLossPercent,
    };
    for (const [id, value] of Object.entries(values)) {
      const input = $(`#${id}`);
      if (input) { input.value = String(value); input.disabled = state.pingLab.running; }
    }
    for (const [id, key] of [
      ['pingDontFragment', 'dontFragment'],
      ['pingCheckRateLimit', 'includeRateLimit'],
      ['pingCheckMtu', 'includeMtuSweep'],
      ['pingIncludeTrace', 'includeTrace'],
    ]) {
      const input = $(`#${id}`);
      if (input) { input.checked = Boolean(state.pingLab[key]); input.disabled = state.pingLab.running; }
    }
    const run = $('[data-action="ping-run"]');
    const stop = $('[data-action="ping-stop"]');
    if (run) run.disabled = state.pingLab.running;
    if (stop) { stop.hidden = !state.pingLab.running; stop.disabled = !state.pingLab.running; }
    renderPingTargets();
    renderSourceAddressOptions();
    renderPingLabResults();
    renderPingLabChart();
    renderPingLabEvents();
  }

  function describePingLabRoute(profile) {
    const routes = ['ipv4', 'ipv6'].flatMap((key) => (profile?.routes?.[key] || []).slice(0, 1).map((route) => {
      const family = key === 'ipv4' ? 'IPv4' : 'IPv6';
      const gateway = route.gateway || 'direct';
      const interfaceName = route.interfaceName || route.interfaceIndex || profile.interfaceName || '—';
      return `${family} ${gateway} · ${interfaceName}`;
    }));
    return routes.join(' / ') || profile?.interfaceName || '—';
  }

  function makePingLabEvent(target, type, value) {
    const event = {
      timestamp: new Date().toISOString(),
      target: String(target || 'Ping target').slice(0, 120),
      type: String(type || '').slice(0, 80),
      value: String(value || '').slice(0, 180),
    };
    state.pingLab.events.push(event);
    state.pingLab.events = state.pingLab.events.slice(-500);
    renderPingLabEvents();
    savePingLab();
    if ('Notification' in window && Notification.permission === 'granted') {
      try { new Notification(`DNS Pulse · ${event.type}`, { body: `${event.target}: ${event.value}` }); } catch { /* Notifications are optional. */ }
    }
  }

  function evaluatePingLabAlert(targetId, name, samples) {
    const windowSamples = samples.slice(-60);
    if (windowSamples.length < 10) return;
    const replies = windowSamples.filter((sample) => sample.received && Number.isFinite(sample.ms));
    const p95 = percentile(replies.map((sample) => sample.ms), 95);
    const loss = ((windowSamples.length - replies.length) / windowSamples.length) * 100;
    const p95Bad = state.pingLab.alertP95Ms > 0 && Number.isFinite(p95) && p95 > state.pingLab.alertP95Ms;
    const lossBad = state.pingLab.alertLossPercent > 0 && loss > state.pingLab.alertLossPercent;
    const active = p95Bad || lossBad;
    const wasActive = Boolean(state.pingLab.alertStates[targetId]);
    if (active && !wasActive) {
      state.pingLab.alertStates[targetId] = true;
      const details = [
        p95Bad ? `P95 ${number(p95)} ms` : '',
        lossBad ? `${tr('pingLoss')} ${number(loss, 0)}%` : '',
      ].filter(Boolean).join(' · ');
      makePingLabEvent(name, tr('pingAlertHigh'), details);
    } else if (!active && wasActive) {
      state.pingLab.alertStates[targetId] = false;
      makePingLabEvent(name, tr('pingAlertRecovered'), `P95 ${number(p95)} ms · ${tr('pingLoss')} ${number(loss, 0)}%`);
    }
  }

  function handlePingLabSample(event) {
    const sample = event.sample;
    if (!sample || typeof event.targetId !== 'string') return;
    const entry = { ...sample, name: event.name, family: event.family, address: event.address, targetId: event.targetId };
    const series = state.pingLab.samples[event.targetId] || [];
    series.push(entry);
    state.pingLab.samples[event.targetId] = series.slice(-240);
    evaluatePingLabAlert(event.targetId, event.name, state.pingLab.samples[event.targetId]);
    const allSamples = Object.values(state.pingLab.samples).reduce((total, values) => total + values.length, 0);
    const status = $('#pingLabStatus');
    if (status && state.pingLab.running) {
      status.textContent = tr('pingRunning', {
        elapsed: Math.floor((Date.now() - (state.pingLab.startedAt || Date.now())) / 1000),
        samples: allSamples,
      });
    }
    renderPingLabChart();
  }

  function renderPingLabChart() {
    const container = $('#pingLabChart');
    if (!container) return;
    const series = Object.entries(state.pingLab.samples).map(([targetId, samples], index) => ({
      targetId,
      samples: samples.filter((sample) => Number.isFinite(Date.parse(sample.timestamp))),
      color: ['#397fcb', '#2da878', '#e49b43', '#9b70c8', '#d66d73'][index % 5],
    })).filter((item) => item.samples.length);
    if (!series.length) {
      container.innerHTML = `<div class="advanced-chart-empty">${h(tr('pingNoTargets'))}</div>`;
      return;
    }
    const all = series.flatMap((item) => item.samples);
    const times = all.map((sample) => Date.parse(sample.timestamp));
    const firstTime = Math.min(...times);
    const lastTime = Math.max(...times);
    const values = all.filter((sample) => sample.received && Number.isFinite(sample.ms)).map((sample) => sample.ms);
    const width = 620;
    const height = 210;
    const left = 44;
    const right = 14;
    const top = 12;
    const bottom = 26;
    const plotWidth = width - left - right;
    const plotHeight = height - top - bottom;
    const maxRtt = Math.max(10, ...values, 1);
    const x = (sample) => left + (lastTime === firstTime ? plotWidth / 2 : ((Date.parse(sample.timestamp) - firstTime) / (lastTime - firstTime)) * plotWidth);
    const y = (ms) => top + plotHeight - (Math.max(0, ms) / maxRtt) * plotHeight;
    const grid = [0, 0.5, 1].map((ratio) => {
      const py = top + plotHeight - ratio * plotHeight;
      return `<line x1="${left}" y1="${py}" x2="${width - right}" y2="${py}" stroke="#e9eef5"/><text x="${left - 6}" y="${py + 3}" text-anchor="end" fill="#8592a5" font-size="9">${h(number(maxRtt * ratio))}</text>`;
    }).join('');
    const paths = series.map((item) => {
      const points = item.samples.filter((sample) => sample.received && Number.isFinite(sample.ms))
        .map((sample) => `${x(sample).toFixed(1)},${y(sample.ms).toFixed(1)}`);
      const losses = item.samples.filter((sample) => !sample.received).map((sample) => `<path d="M${(x(sample) - 3).toFixed(1)} ${height - bottom - 2} l6 6 m-6 0 l6 -6" stroke="#d65761" stroke-width="1.5"><title>${h(item.targetId)} · ${h(sample.timestamp)} · loss</title></path>`).join('');
      const dots = item.samples.filter((sample) => sample.received && Number.isFinite(sample.ms)).map((sample) => `<circle cx="${x(sample).toFixed(1)}" cy="${y(sample.ms).toFixed(1)}" r="2.5" fill="${item.color}"><title>${h(item.targetId)} · ${h(sample.timestamp)} · ${h(number(sample.ms))} ms</title></circle>`).join('');
      return `${points.length ? `<polyline points="${points.join(' ')}" fill="none" stroke="${item.color}" stroke-width="2" stroke-linecap="round"/>` : ''}${dots}${losses}`;
    }).join('');
    const legend = series.map((item) => `<span><i style="--series-color:${item.color}"></i>${h(item.samples[0].name || item.targetId)} · IPv${h(item.samples[0].family)}</span>`).join('');
    container.innerHTML = `<svg class="advanced-chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${h(tr('pingChartTitle'))}">${grid}${paths}<text x="${left}" y="${height - 5}" fill="#8794a7" font-size="9">${h(shortTime(new Date(firstTime).toISOString()))}</text><text x="${width - right}" y="${height - 5}" text-anchor="end" fill="#8794a7" font-size="9">${h(shortTime(new Date(lastTime).toISOString()))}</text></svg><div class="advanced-chart-legend">${legend}</div>`;
  }

  function renderPingLabResults() {
    const container = $('#pingLabResults');
    if (!container) return;
    if (!state.pingLab.results.length) {
      container.innerHTML = '';
      const routeStatus = $('#pingLabRouteStatus');
      if (routeStatus) { routeStatus.textContent = ''; routeStatus.classList.remove('is-error'); }
      return;
    }
    container.innerHTML = state.pingLab.results.map((result) => {
      const icmp = result.icmp;
      const packetSamples = Array.isArray(icmp?.packetSamples) ? icmp.packetSamples : [];
      let currentLossStreak = 0;
      let longestLossStreak = 0;
      for (const packet of packetSamples) {
        if (!packet.received) {
          currentLossStreak += 1;
          longestLossStreak = Math.max(longestLossStreak, currentLossStreak);
        } else currentLossStreak = 0;
      }
      const lossStreak = tr('pingLossStreak', { count: longestLossStreak });
      const pingSummary = icmp?.reachable
        ? `P50 ${number(icmp.p50Ms ?? icmp.ms)} ms · P95 ${number(icmp.p95Ms)} ms · ${tr('speedPingMinMax', { min: number(icmp.minMs), max: number(icmp.maxMs) })} · ${tr('pingLoss')} ${number(icmp.lossPercent, 0)}% · ${icmp.replies}/${icmp.attempts} · ${lossStreak}`
        : `${tr('pingLoss')} ${number(icmp?.lossPercent, 0)}% · ${icmp?.error || icmp?.errorCode || tr('pingNoTargets')} · ${lossStreak}`;
      const portRows = [53, 853, 443].map((port) => {
        const probe = result.tcp?.[port];
        const label = probe?.connected ? `${tr('pingConnected')} · ${number(probe.ms)} ms` : `${tr('pingRefused')}${probe?.errorCode ? ` · ${probe.errorCode}` : ''}`;
        return `<span class="advanced-ping-port ${probe?.connected ? 'is-good' : 'is-muted'}">${h(port)}: ${h(label)}</span>`;
      }).join('');
      const rate = result.rateLimit?.supported
        ? `${result.rateLimit.inconclusive ? tr('pingRateLimitInconclusive') : (result.rateLimit.possibleRateLimit ? tr('pingRateLimit') : tr('pingRateLimitNo'))} · ${tr('pingRateLimitSamples', {
          fast: Number.isFinite(result.rateLimit.fast?.lossPercent) ? `${number(result.rateLimit.fast.lossPercent, 0)}%` : '—',
          spaced: Number.isFinite(result.rateLimit.spaced?.lossPercent) ? `${number(result.rateLimit.spaced.lossPercent, 0)}%` : '—',
        })}`
        : (result.rateLimit?.supported === false ? tr('pingRateLimitInconclusive') : '');
      const mtu = result.mtuSweep
        ? (result.mtuSweep.supported === false
          ? tr('pingDfUnsupported')
          : (result.mtuSweep.estimatedMtuBytes ? `${tr('pingMtu')}: ${number(result.mtuSweep.estimatedMtuBytes, 0)} bytes` : tr('pingMtuInconclusive')))
        : '';
      const trace = result.routeTrace?.output
        ? `<details class="advanced-ping-trace"><summary>${h(tr('traceTitle'))}</summary><pre>${h(result.routeTrace.output)}</pre></details>`
        : '';
      const dfWarning = state.pingLab.result?.settings?.dontFragment && result.family === 4 && result.dontFragmentSupported === false
        ? `<small>${h(tr('pingDfUnsupported'))}</small>`
        : '';
      return `<article class="advanced-ping-result-card"><div class="advanced-ping-result-heading"><strong>${h(result.name)}</strong><span>${h(result.address || result.inputAddress)} · IPv${h(result.family || '—')}</span></div><p>${h(pingSummary)}</p><p>${h(tr('pingJitter'))}: ${number(icmp?.meanJitterMs ?? icmp?.jitterMs)} ms</p><div class="advanced-ping-ports">${portRows}</div>${rate ? `<small>${h(rate)}</small>` : ''}${mtu ? `<small>${h(mtu)}</small>` : ''}${dfWarning}${result.error ? `<small class="is-error">${h(result.error)}</small>` : ''}${trace}</article>`;
    }).join('');
    const routeStatus = $('#pingLabRouteStatus');
    if (routeStatus) {
      const changed = state.pingLab.result?.routeChanged;
      routeStatus.textContent = changed ? tr('pingRouteChanged') : tr('pingRouteStable');
      routeStatus.classList.toggle('is-error', Boolean(changed));
    }
  }

  function renderPingLabEvents() {
    const container = $('#pingLabEvents');
    if (!container) return;
    container.innerHTML = state.pingLab.events.length
      ? [...state.pingLab.events].reverse().slice(0, 80).map((event) => `<tr><td>${h(dateTime(event.timestamp))}</td><td>${h(event.target)}</td><td>${h(event.type)}</td><td>${h(event.value)}</td></tr>`).join('')
      : `<tr><td colspan="4" class="advanced-empty-cell">${h(tr('pingEventsEmpty'))}</td></tr>`;
  }

  async function runPingLab(button) {
    if (state.pingLab.running) return;
    const selected = getPingLabCatalog().filter((target) => state.pingLab.targets.includes(target.address)).slice(0, 4);
    if (!selected.length) {
      setNotice('pingLabStatus', tr('pingNoTargets'), true);
      return;
    }
    state.pingLab.durationSec = Number($('#pingDuration')?.value) || 30;
    state.pingLab.family = $('#pingFamily')?.value || 'auto';
    state.pingLab.packetSize = clamp(Number($('#pingPacketSize')?.value), 32, 1472, 56);
    state.pingLab.sourceAddress = $('#pingSourceAddress')?.value || '';
    state.pingLab.dontFragment = Boolean($('#pingDontFragment')?.checked);
    state.pingLab.includeRateLimit = Boolean($('#pingCheckRateLimit')?.checked);
    state.pingLab.includeMtuSweep = Boolean($('#pingCheckMtu')?.checked);
    state.pingLab.includeTrace = Boolean($('#pingIncludeTrace')?.checked);
    state.pingLab.alertP95Ms = clamp(Number($('#pingAlertP95')?.value), 0, 60_000, 150);
    state.pingLab.alertLossPercent = clamp(Number($('#pingAlertLoss')?.value), 0, 100, 10);
    state.pingLab.samples = {};
    state.pingLab.alertStates = {};
    state.pingLab.results = [];
    state.pingLab.result = null;
    state.pingLab.startedAt = Date.now();
    state.pingLab.running = true;
    savePingLab();
    renderPingLabControls();
    setNotice('pingLabStatus', tr('pingRunning', { elapsed: 0, samples: 0 }));
    const timeoutMs = (state.pingLab.durationSec * 1000) + 75_000;
    try {
      const result = await requestPingLabStream({
        targets: selected,
        durationSec: state.pingLab.durationSec,
        family: state.pingLab.family,
        packetSize: state.pingLab.packetSize,
        sourceAddress: state.pingLab.sourceAddress || null,
        dontFragment: state.pingLab.dontFragment,
        includeRateLimit: state.pingLab.includeRateLimit,
        includeMtuSweep: state.pingLab.includeMtuSweep,
        includeTrace: state.pingLab.includeTrace,
      }, timeoutMs, () => {});
      if (result) {
        state.pingLab.result = result;
        state.pingLab.results = Array.isArray(result.results) ? result.results : [];
        if (result.routeChanged) {
          makePingLabEvent(tr('pingRouteNetwork'), tr('pingRouteChanged'), `${describePingLabRoute(result.routeBefore)} → ${describePingLabRoute(result.routeAfter)}`);
        }
        state.pingLab.running = false;
        state.pingLab.startedAt = null;
        renderPingLabResults();
        renderPingLabControls();
        savePingLab();
        setNotice('pingLabStatus', tr('pingComplete', { time: dateTime(result.checkedAt), duration: number(result.durationMs / 1000, 0) }));
      }
    } catch (error) {
      state.pingLab.running = false;
      state.pingLab.startedAt = null;
      renderPingLabControls();
      setNotice('pingLabStatus', error.message === 'PING_LAB_CANCELLED' ? tr('pingStop') : (error.message || tr('actionFailed')), error.message !== 'PING_LAB_CANCELLED');
    } finally {
      state.pingLab.controller = null;
    }
  }

  function stopPingLab() {
    try { state.pingLab.controller?.abort(); } catch { /* The request may have completed. */ }
  }

  function escapePingEventCsvCell(value) {
    let text = String(value ?? '');
    if (typeof value === 'string' && /^[\u0000-\u0020\u00a0]*[=+\-@]/.test(value)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  }

  function exportPingLabEvents() {
    if (!state.pingLab.events.length) {
      setNotice('pingLabStatus', tr('pingEventsEmpty'), true);
      return;
    }
    const rows = [
      [tr('pingEventTime'), tr('pingEventTarget'), tr('pingEventType'), tr('pingEventValue')],
      ...state.pingLab.events.map((event) => [event.timestamp, event.target, event.type, event.value]),
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(escapePingEventCsvCell).join(',')).join('\r\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `dns-pulse-ping-events-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  async function requestPingNotificationPermission() {
    if (!('Notification' in window)) {
      setNotice('pingLabStatus', tr('monitorUnsupported'), true);
      return;
    }
    try { await Notification.requestPermission(); } catch { /* The browser may suppress the request. */ }
    setNotice('pingLabStatus', Notification.permission === 'granted' ? tr('monitorPermissionGranted') : tr('monitorPermissionDenied'));
  }

  function getApproximateSpeedLocation() {
    const location = app.getApproximateLocation?.();
    if (!location || typeof location !== 'object') return null;
    return location;
  }

  function getApproximateSpeedLocationName(location) {
    if (!location) return '';
    let country = location.country || '';
    if (!country && location.countryCode) {
      try {
        country = new Intl.DisplayNames([locale()], { type: 'region' }).of(location.countryCode) || location.countryCode;
      } catch {
        country = location.countryCode;
      }
    }
    return [location.city, location.region, country].filter(Boolean).join(', ');
  }

  function getSpeedServerName(server) {
    if (!server || typeof server !== 'object') return '';
    const language = app.getLanguage() === 'en' ? 'en' : 'ru';
    const city = language === 'en' ? (server.city || server.cityRu) : (server.cityRu || server.city);
    const country = language === 'en' ? (server.country || server.countryRu) : (server.countryRu || server.country);
    if (city && country && city.trim().toLowerCase() === country.trim().toLowerCase()) return city;
    return [city, country].filter(Boolean).join(', ') || server.name || '';
  }

  function getSpeedServerOptionLabel(server) {
    const name = getSpeedServerName(server);
    const values = { server: name, latency: number(server.httpLatencyMs), jitter: number(server.httpLatencyIqrMs ?? 0) };
    if (Number.isFinite(server.distanceKm)) {
      return tr('speedServerOptionDistance', { ...values, distance: number(server.distanceKm, 0) });
    }
    return tr('speedServerOptionLatency', values);
  }

  function renderSpeedServerControls() {
    const location = getApproximateSpeedLocation();
    const locationChecked = typeof app.isExternalIpChecked === 'function' ? app.isExternalIpChecked() : true;
    const locationName = getApproximateSpeedLocationName(location);
    const locationText = !locationChecked
      ? tr('speedLocationPending')
      : (locationName ? tr('speedLocationLabel', { location: locationName }) : tr('speedLocationUnavailable'));
    document.querySelectorAll('[data-speed-location]').forEach((element) => { element.textContent = locationText; });

    const nearest = state.speedServers[0];
    let nearestText = '';
    if (nearest && Number.isFinite(nearest.distanceKm)) {
      nearestText = tr('speedNearestAvailable', {
        server: getSpeedServerName(nearest),
        distance: number(nearest.distanceKm, 0),
      });
    } else if (nearest) {
      nearestText = tr('speedNearestByLatency', {
        server: getSpeedServerName(nearest),
        latency: number(nearest.httpLatencyMs),
      });
    }
    document.querySelectorAll('[data-speed-nearest]').forEach((element) => { element.textContent = nearestText; });

    let catalogStatus = '';
    const selectedIsAvailable = state.speedServers.some((server) => server.id === state.selectedSpeedServerId);
    if (state.speedServersLoading) catalogStatus = tr('speedServersChecking');
    else if (state.speedServersError) catalogStatus = tr('speedServersError');
    else if (state.speedServersCheckedAt && !state.speedServers.length) catalogStatus = tr('speedServersEmpty');
    else if (state.speedServersCheckedAt && state.selectedSpeedServerId !== 'auto' && !selectedIsAvailable) {
      catalogStatus = tr('speedManualUnavailable');
    }
    else if (!state.speedServersCheckedAt) catalogStatus = tr('speedServersChecking');
    document.querySelectorAll('[data-speed-server-status]').forEach((element) => {
      element.textContent = catalogStatus;
      element.classList.toggle('is-error', Boolean(state.speedServersError || (state.speedServersCheckedAt && state.selectedSpeedServerId !== 'auto' && !selectedIsAvailable)));
    });

    const automaticOption = `<option value="auto">${h(tr('speedAutoOption'))}</option>`;
    const missingSelection = state.selectedSpeedServerId !== 'auto' && !selectedIsAvailable
      ? `<option value="${h(state.selectedSpeedServerId)}" selected disabled>${h(tr(state.speedServersCheckedAt ? 'speedManualUnavailable' : 'speedManualUnverified'))}</option>`
      : '';
    const serverOptions = state.speedServers.map((server) => `<option value="${h(server.id)}">${h(getSpeedServerOptionLabel(server))}</option>`).join('');
    document.querySelectorAll('[data-speed-server-select]').forEach((select) => {
      select.innerHTML = `${automaticOption}${missingSelection}${serverOptions}`;
      select.value = state.selectedSpeedServerId;
      if (!select.value) select.value = 'auto';
      select.disabled = state.speedTestRunning || state.speedServersLoading || Boolean(state.speedCustomServerUrl.trim());
      select.setAttribute('aria-busy', String(state.speedServersLoading));
    });
    document.querySelectorAll('[data-action="refresh-speed-servers"]').forEach((button) => {
      button.disabled = state.speedTestRunning || state.speedServersLoading || Boolean(state.speedCustomServerUrl.trim());
      button.setAttribute('aria-busy', String(state.speedServersLoading));
    });
  }

  async function loadSpeedTestServers(ipFamily = state.speedIpFamily) {
    const family = ['auto', '4', '6'].includes(String(ipFamily)) ? String(ipFamily) : 'auto';
    if (state.speedServersLoading && state.speedServersLoadingFamily === family) return state.speedServersPromise;
    const requestId = ++state.speedServerRequestId;
    const location = getApproximateSpeedLocation();
    const coordinates = Number.isFinite(location?.latitude) && Number.isFinite(location?.longitude)
      ? { latitude: location.latitude, longitude: location.longitude }
      : null;
    state.speedServersLoading = true;
    state.speedServersLoadingFamily = family;
    state.speedServersError = false;
    state.speedServers = [];
    state.speedServersFamily = family;
    state.speedServersCheckedAt = null;
    renderSpeedServerControls();
    const request = (async () => {
      try {
        const sourceAddress = state.speedSourceAddress || null;
        const response = await requestJson('/api/speed-test/servers', { location: coordinates, ipFamily: family, sourceAddress }, 30_000);
        if (requestId !== state.speedServerRequestId) return;
        state.speedServers = Array.isArray(response.servers)
          ? response.servers.filter((server) => server
            && server.available === true
            && typeof server.id === 'string'
            && server.id.trim()
            && ((typeof server.name === 'string' && server.name.trim())
              || (typeof server.city === 'string' && server.city.trim())
              || (typeof server.cityRu === 'string' && server.cityRu.trim())))
          : [];
        state.speedServersCheckedAt = typeof response.checkedAt === 'string' ? response.checkedAt : new Date().toISOString();
        state.speedServersError = false;
      } catch {
        if (requestId !== state.speedServerRequestId) return;
        state.speedServers = [];
        state.speedServersCheckedAt = null;
        state.speedServersError = true;
      } finally {
        if (requestId === state.speedServerRequestId) {
          state.speedServersLoading = false;
          state.speedServersLoadingFamily = null;
          state.speedServersPromise = null;
          renderSpeedServerControls();
        }
      }
    })();
    state.speedServersPromise = request;
    return request;
  }

  function setSelectedSpeedServer(serverId) {
    const requestedId = typeof serverId === 'string' ? serverId : 'auto';
    const isAvailable = requestedId === 'auto' || state.speedServers.some((server) => server.id === requestedId);
    if (!isAvailable) return;
    state.selectedSpeedServerId = requestedId;
    saveSpeedServerPreference();
    renderSpeedServerControls();
  }

  function addSpeedHistory(result, options = {}) {
    const entry = {
      checkedAt: result.checkedAt || new Date().toISOString(),
      latencyMs: Number.isFinite(result.latencyMs) ? result.latencyMs : null,
      pingMs: Number.isFinite(result.icmpPing?.ms) ? result.icmpPing.ms : null,
      downloadMbps: Number.isFinite(result.downloadMbps) ? result.downloadMbps : null,
      uploadMbps: Number.isFinite(result.uploadMbps) ? result.uploadMbps : null,
      downloadBytes: Number.isFinite(result.downloadBytes) ? result.downloadBytes : null,
      uploadBytes: Number.isFinite(result.uploadBytes) ? result.uploadBytes : null,
      totalDataBytes: Number.isFinite(result.totalDataBytes) ? result.totalDataBytes : null,
      dataLimitBytes: Number.isFinite(result.dataLimitBytes) ? result.dataLimitBytes : null,
      maxDataMb: Number.isFinite(result.maxDataMb) ? result.maxDataMb : state.speedDataLimitMb,
      ipFamily: [4, 6].includes(Number(result.ipFamily)) ? Number(result.ipFamily) : 'auto',
      streamCount: Number.isFinite(result.streamCount) ? result.streamCount : state.speedStreamCount,
      repeatCount: Number.isFinite(result.repeatCount) ? result.repeatCount : 1,
      repeatRange: result.repeatRange || null,
      serverCpuPercent: Number.isFinite(result.serverCpuPercent) ? result.serverCpuPercent : null,
      clientDiagnostics: result.clientDiagnostics || null,
      comparisonLabel: typeof options.label === 'string' ? options.label : null,
      provider: String(result.provider || 'Cloudflare speed test'),
      serverName: String(result.serverName || result.provider || ''),
    };
    state.history.speedTests.unshift(entry);
    state.history.speedTests = state.history.speedTests.slice(0, SPEED_HISTORY_LIMIT);
    if (options.display !== false) {
      state.speedResult = { ...result, ...entry };
      if (state.speedLive) {
        state.speedLive.running = false;
        state.speedLive.phase = 'complete';
        state.speedLive.endedAt = Date.now();
        state.speedLive.finalMbps.download = entry.downloadMbps;
        state.speedLive.finalMbps.upload = entry.uploadMbps;
        state.speedLive.currentDirection = entry.uploadMbps != null ? 'upload' : 'download';
        renderSpeedLive();
      }
      renderSpeedResults();
      renderSpeedOptions();
    }
    saveHistory();
    renderHistory();
  }

  function renderSpeedSampleChart(samples, label, color) {
    const valid = (Array.isArray(samples) ? samples : []).filter((sample) => Number.isFinite(sample?.mbps) && sample.mbps >= 0);
    if (valid.length < 2) return '';
    const sorted = valid.slice().sort((a, b) => {
      const at = Date.parse(a.timestamp);
      const bt = Date.parse(b.timestamp);
      return Number.isFinite(at) && Number.isFinite(bt) ? at - bt : (a.elapsedMs || 0) - (b.elapsedMs || 0);
    });
    const reduced = sorted.length <= 120
      ? sorted
      : Array.from({ length: 120 }, (_, index) => sorted[Math.round((index * (sorted.length - 1)) / 119)]);
    const medianRate = percentile(valid.map((sample) => sample.mbps), 50) || 0;
    const maxRate = Math.max(1, ...reduced.map((sample) => sample.mbps));
    const width = 620;
    const height = 150;
    const left = 42;
    const right = 12;
    const top = 10;
    const bottom = 24;
    const plotWidth = width - left - right;
    const plotHeight = height - top - bottom;
    const times = reduced.map((sample) => Date.parse(sample.timestamp)).filter(Number.isFinite);
    const firstTime = times.length ? Math.min(...times) : null;
    const lastTime = times.length ? Math.max(...times) : null;
    const x = (sample, index) => firstTime !== null && lastTime !== null && lastTime > firstTime
      ? left + ((Date.parse(sample.timestamp) - firstTime) / (lastTime - firstTime)) * plotWidth
      : left + (index / Math.max(1, reduced.length - 1)) * plotWidth;
    const y = (rate) => top + plotHeight - (rate / maxRate) * plotHeight;
    const points = reduced.map((sample, index) => `${x(sample, index).toFixed(1)},${y(sample.mbps).toFixed(1)}`);
    const drops = reduced.map((sample, index) => sample.mbps < medianRate * 0.5
      ? `<circle cx="${x(sample, index).toFixed(1)}" cy="${y(sample.mbps).toFixed(1)}" r="3.4" fill="#d65761"><title>${h(sample.timestamp ? dateTime(sample.timestamp) : `${number(sample.elapsedMs / 1000)} s`)} · ${h(number(sample.mbps))} ${h(tr('speedMbit'))} · ${h(tr('speedDropMarker'))}</title></circle>`
      : '').join('');
    const dots = reduced.map((sample, index) => `<circle cx="${x(sample, index).toFixed(1)}" cy="${y(sample.mbps).toFixed(1)}" r="2" fill="${color}"><title>${h(sample.timestamp ? dateTime(sample.timestamp) : `${number(sample.elapsedMs / 1000)} s`)} · ${h(number(sample.mbps))} ${h(tr('speedMbit'))}</title></circle>`).join('');
    const middleLabel = `${number(medianRate)} ${tr('speedMbit')}`;
    const yMedian = y(medianRate);
    const axisLabels = firstTime !== null && lastTime !== null
      ? `<text x="${left}" y="${height - 5}" fill="#8794a7" font-size="9">${h(shortTime(new Date(firstTime).toISOString()))}</text><text x="${width - right}" y="${height - 5}" text-anchor="end" fill="#8794a7" font-size="9">${h(shortTime(new Date(lastTime).toISOString()))}</text>`
      : '';
    return `<figure class="advanced-speed-sample-chart"><figcaption>${h(label)} · ${h(tr('speedSampleCount', { count: valid.length }))} · P50 ${h(middleLabel)}</figcaption><svg class="advanced-chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${h(label)} ${h(tr('speedSampleTimeline'))}"><line x1="${left}" y1="${yMedian}" x2="${width - right}" y2="${yMedian}" stroke="#b5c2d2" stroke-dasharray="4 4"><title>P50 ${h(middleLabel)}</title></line><polyline points="${points.join(' ')}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>${dots}${drops}${axisLabels}</svg></figure>`;
  }

  function renderSpeedResults() {
    if (!state.speedResult) return;
    const container = $('#speedResults');
    const heroContainer = document.getElementById('heroSpeedResults');
    const heroServer = document.getElementById('heroSpeedServer');
    const result = state.speedResult;
    const rangeDetail = (range) => {
      if (!range || !Number.isFinite(range.min) || !Number.isFinite(range.max)) return '';
      const ci = range.ci95;
      const confidence = ci ? ` · ${tr('speedCi95')}: ${number(ci.low)}–${number(ci.high)} ${tr('speedMbit')} (n=${ci.n})` : '';
      return `${tr('speedRepeatRange')}: ${number(range.min)}–${number(range.max)} ${tr('speedMbit')}${confidence}`;
    };
    const transferDetail = (bytes, transfer, range) => {
      const p = transfer?.percentiles;
      const distribution = p && Number.isFinite(p.p10Mbps)
        ? `${tr('speedSpeedPercentiles')}: ${number(p.p10Mbps)} / ${number(p.p50Mbps)} / ${number(p.p90Mbps)} ${tr('speedMbit')} · ${tr('speedDrops')}: ${p.dropCount ?? 0}`
        : '';
      return [
        transfer ? tr('speedData', { bytes: formatBytes(bytes), completed: transfer.completedStreams || 0, streams: transfer.streams || 0 }) : '',
        rangeDetail(range),
        distribution,
      ].filter(Boolean).join(' · ');
    };
    const ping = result.icmpPing;
    const pingValue = ping?.reachable && Number.isFinite(ping.ms) ? `${number(ping.ms)} ms` : '—';
    const pingDetail = ping?.reachable
      ? `P50 ${number(ping.p50Ms ?? ping.ms)} ms · P95 ${number(ping.p95Ms)} ms · ${ping.replies ?? 0}/${ping.attempts ?? 3} · ${number(ping.lossPercent, 0)}% loss`
      : tr('speedPingNoReply');
    const downloadValue = result.downloadMbps == null ? '—' : `${number(result.downloadMbps)} ${tr('speedMbit')}`;
    const uploadValue = result.uploadMbps == null ? '—' : `${number(result.uploadMbps)} ${tr('speedMbit')}`;
    const serverName = getSpeedServerName(result) || result.serverName || result.provider || '';
    const serverLatency = Number.isFinite(result.serverPingMs) ? result.serverPingMs : result.latencyMs;
    const serverLatencyText = serverLatency == null ? '—' : number(serverLatency);
    const isFallback = result.serverSelection === 'cloudflare-anycast-fallback';
    const isManual = result.serverSelection === 'manual';
    const isCustom = result.serverSelection === 'custom';
    const diagnosticNote = tr(isFallback ? 'speedDiagnosticFallback' : (isCustom ? 'speedDiagnosticCustom' : (isManual ? 'speedDiagnosticManual' : 'speedDiagnosticAutomatic')));
    const serverRotationNote = Array.isArray(result.serverRotation) && result.serverRotation.length > 1
      ? tr('speedServerAlternation', { servers: result.serverRotation.join(' ↔ ') })
      : '';
    const selectionCandidates = Array.isArray(result.selectionDiagnostics?.candidates)
      ? result.selectionDiagnostics.candidates
      : [];
    const selectionDetails = selectionCandidates.length
      ? `<details class="advanced-speed-selection-details"><summary>${h(tr('speedSelectionCompared', { count: selectionCandidates.length }))}</summary><ul>${selectionCandidates.map((candidate) => {
        const candidateName = getSpeedServerName(candidate) || candidate.serverName || candidate.serverId;
        return `<li>${h(tr('speedSelectionCandidate', {
          server: candidateName,
          distance: Number.isFinite(candidate.distanceKm) ? number(candidate.distanceKm, 0) : '—',
          latency: Number.isFinite(candidate.latencyMs) ? number(candidate.latencyMs) : '—',
          jitter: Number.isFinite(candidate.latencyIqrMs) ? number(candidate.latencyIqrMs) : '—',
          download: Number.isFinite(candidate.downloadMbps) ? number(candidate.downloadMbps) : '—',
          upload: Number.isFinite(candidate.uploadMbps) ? number(candidate.uploadMbps) : '—',
          selected: candidate.selected ? tr('speedSelectionChosenSuffix') : '',
        }))}</li>`;
      }).join('')}</ul></details>`
      : '';
    const distanceDetail = Number.isFinite(result.serverDistanceKm)
      ? `<small>${h(tr('speedServerDistance', { distance: number(result.serverDistanceKm, 0) }))}</small>`
      : '';
    const serverBadgeKey = isFallback ? 'speedServerFallback' : (isCustom ? 'speedServerCustom' : (isManual ? 'speedServerManual' : 'speedServerCommunity'));
    const serverCard = serverName
      ? `<article class="advanced-speed-server${isFallback ? ' is-fallback' : ''}"><div class="advanced-speed-server-copy"><span>${h(tr('speedServer'))}</span><strong>${h(serverName)}</strong><small>${h(tr('speedServerDetails', { sponsor: result.serverSponsor || result.provider || '—', latency: serverLatencyText }))}</small>${distanceDetail}</div><span class="advanced-speed-server-badge">${h(tr(serverBadgeKey))}</span></article>`
      : '';
    const latencyDetail = result.latency
      ? `${tr('speedLatencyUnderDownload')}: ${number(result.latency.underDownloadLoad?.ms)} ms · ${tr('speedLatencyUnderUpload')}: ${number(result.latency.underUploadLoad?.ms)} ms · ${tr('speedLatencyAfter')}: ${number(result.latency.afterLoad?.ms)} ms`
      : '';
    const connection = result.connectionTimings || {};
    const stageValue = (value) => Number.isFinite(value) ? `${number(value)} ms` : tr('speedNoStageTiming');
    const connectionDetail = tr('speedConnectionTimings', {
      dns: stageValue(connection.dnsLookupMs),
      tcp: stageValue(connection.tcpConnectMs),
      tls: stageValue(connection.tlsHandshakeMs),
      ttfb: stageValue(connection.httpTtfbMs ?? result.httpTtfbMs ?? result.latencyMs),
    });
    const bufferbloatDetail = Number.isFinite(result.bufferbloat?.maximumDeltaMs)
      ? `${tr('speedBufferbloat')}: +${number(result.bufferbloat.maximumDeltaMs)} ms (${result.bufferbloat.estimate || '—'})`
      : tr('speedBufferbloatUnavailable');
    const advancedCards = [
      [tr('speedPing'), pingValue, '', `${pingDetail} · ${bufferbloatDetail}`],
      [tr('speedLatency'), result.latencyMs == null ? '—' : `${number(result.latencyMs)} ms`, result.latency?.error, `${connectionDetail} · ${latencyDetail}`],
      [tr('speedDownload'), downloadValue, result.download?.error, transferDetail(result.downloadBytes, result.download, result.repeatRange?.download)],
      [tr('speedUpload'), uploadValue, result.upload?.error, transferDetail(result.uploadBytes, result.upload, result.repeatRange?.upload)],
    ];
    if (container) {
      container.innerHTML = `${serverCard}<p class="advanced-speed-diagnostic-note">${h(diagnosticNote)}${serverRotationNote ? ` · ${h(serverRotationNote)}` : ''}</p>${selectionDetails}${advancedCards.map(([label, value, error, detail]) => `<article class="advanced-speed-card"><span>${h(label)}</span><strong>${h(value)}</strong>${detail ? `<small class="advanced-speed-detail">${h(detail)}</small>` : ''}${error ? `<small class="advanced-speed-error">${h(error === 'PARTIAL_TRANSFER' ? tr('speedPartialTransfer') : tr('speedFailure', { error }))}</small>` : ''}</article>`).join('')}${renderSpeedSampleChart(result.download?.timeSamples, tr('speedDownload'), '#3d72f6')}${renderSpeedSampleChart(result.upload?.timeSamples, tr('speedUpload'), '#24a879')}`;
    }
    document.querySelectorAll('[data-speed-diagnostic-note]').forEach((element) => {
      element.textContent = serverName ? diagnosticNote : '';
    });
    if (heroContainer) {
      heroContainer.innerHTML = [
        [tr('speedPing'), pingValue, pingDetail],
        [tr('speedDownload'), downloadValue, transferDetail(result.downloadBytes, result.download, result.repeatRange?.download)],
        [tr('speedUpload'), uploadValue, transferDetail(result.uploadBytes, result.upload, result.repeatRange?.upload)],
      ].map(([label, value, detail]) => `<article class="hero-speed-metric"><span>${h(label)}</span><strong>${h(value)}</strong><small>${h(detail || tr('speedMbit'))}</small></article>`).join('');
    }
    if (heroServer) {
      heroServer.textContent = serverName
        ? tr('speedSelectedServer', { name: serverName, latency: serverLatencyText })
        : tr('speedSelectionHint');
    }
    const warning = $('#speedQualityWarning');
    if (warning) {
      const reasons = [];
      const diagnostics = result.clientDiagnostics || {};
      if (result.routeChanged || diagnostics.routeChanged) reasons.push(tr('speedRouteChanged'));
      if (diagnostics.hiddenDuring) reasons.push(tr('speedHiddenDuring'));
      if ((Number.isFinite(diagnostics.maxEventLoopLagMs) && diagnostics.maxEventLoopLagMs >= 150)
        || (Number.isFinite(result.serverCpuPercent) && result.serverCpuPercent >= 85)) reasons.push(tr('speedHighLoad'));
      warning.hidden = reasons.length === 0;
      const text = warning.querySelector('span');
      if (text) text.textContent = reasons.length ? tr('speedQualityWarning', { reasons: reasons.join(', ') }) : '';
    }
  }

  function renderSpeedComparison() {
    const container = $('#speedComparisonResults');
    const comparison = state.speedComparison;
    if (!container) return;
    if (!comparison?.entries?.length) {
      container.innerHTML = '';
      container.hidden = true;
      return;
    }
    const rows = comparison.entries.map((entry) => {
      if (!entry.result) {
        return `<tr><td>${h(entry.label)}</td><td colspan="6" class="is-error">${h(tr('speedComparisonError', { error: entry.error || tr('actionFailed') }))}</td></tr>`;
      }
      const result = entry.result;
      const server = getSpeedServerName(result) || result.serverName || result.provider || '—';
      const family = result.ipFamily === 4 ? 'IPv4' : (result.ipFamily === 6 ? 'IPv6' : tr('speedIpFamilyAuto'));
      const downloadRange = formatSpeedRange(result.repeatRange?.download);
      const uploadRange = formatSpeedRange(result.repeatRange?.upload);
      const download = result.downloadMbps == null ? '—' : `${number(result.downloadMbps)} ${tr('speedMbit')}${downloadRange ? ` · ${downloadRange}` : ''}`;
      const upload = result.uploadMbps == null ? '—' : `${number(result.uploadMbps)} ${tr('speedMbit')}${uploadRange ? ` · ${uploadRange}` : ''}`;
      return `<tr><td>${h(entry.label)}</td><td>${h(server)}</td><td>${h(family)}</td><td>${h(result.streamCount ?? '—')}</td><td>${Number.isFinite(result.latencyMs) ? `${h(number(result.latencyMs))} ms` : '—'}</td><td>${h(download)}</td><td>${h(upload)}</td></tr>`;
    }).join('');
    let serverSummary = '';
    if (comparison.mode === 'servers') {
      const groups = new Map();
      for (const entry of comparison.entries) {
        const id = entry.result?.serverId || entry.serverId;
        if (!id) continue;
        const group = groups.get(id) || { entries: [], name: getSpeedServerName(entry.result) || entry.result?.serverName || entry.label };
        if (entry.result) group.entries.push(entry.result);
        groups.set(id, group);
      }
      const summaries = [...groups.values()].map((group) => {
        const download = group.entries.map((item) => item.downloadMbps).filter(Number.isFinite);
        const upload = group.entries.map((item) => item.uploadMbps).filter(Number.isFinite);
        const format = (values) => {
          if (!values.length) return '—';
          const center = median(values);
          const interval = confidenceInterval95(values);
          return `${number(center)} ${tr('speedMbit')}${interval ? ` · ${tr('speedCi95')}: ${number(interval.low)}–${number(interval.high)} (n=${interval.n})` : ''}`;
        };
        return `<article class="advanced-speed-server-summary"><strong>${h(group.name)}</strong><small>${h(tr('downloadSeries'))}: ${h(format(download))}</small><small>${h(tr('uploadSeries'))}: ${h(format(upload))}</small></article>`;
      }).join('');
      if (summaries) serverSummary = `<div class="advanced-speed-server-summaries"><h5>${h(tr('speedServerSummary'))}</h5>${summaries}</div>`;
    }
    const trafficSummary = Number.isFinite(comparison.totalTrafficBudgetBytes) && Number.isFinite(comparison.totalTrafficBytesUsed)
      ? `<p>${h(tr('speedComparisonTrafficBudget', {
        used: number(comparison.totalTrafficBytesUsed / 1_000_000, 2),
        budget: number(comparison.totalTrafficBudgetBytes / 1_000_000, 2),
      }))}</p>`
      : '';
    container.innerHTML = `<h4>${h(tr('speedComparisonTitle'))}</h4><div class="advanced-table-scroll"><table class="advanced-table"><thead><tr><th>${h(tr('speedComparisonVariant'))}</th><th>${h(tr('speedComparisonServer'))}</th><th>${h(tr('speedComparisonFamily'))}</th><th>${h(tr('speedComparisonStreams'))}</th><th>${h(tr('speedComparisonLatency'))}</th><th>${h(tr('downloadColumn'))}</th><th>${h(tr('uploadColumn'))}</th></tr></thead><tbody>${rows}</tbody></table></div>${serverSummary}${comparison.note ? `<p>${h(comparison.note)}</p>` : ''}${trafficSummary}<p>${h(tr('speedComparisonRouteNote'))}</p>`;
    container.hidden = false;
  }

  function setSpeedStatus(message, isError = false) {
    document.querySelectorAll('[data-speed-status], #speedStatus').forEach((element) => {
      element.textContent = message;
      element.classList.toggle('is-error', isError);
    });
  }

  function setSpeedControlsBusy(busy) {
    const heroButton = document.getElementById('heroSpeedTestButton');
    if (heroButton) {
      heroButton.disabled = busy;
      heroButton.classList.toggle('is-running', busy);
      heroButton.setAttribute('aria-busy', String(busy));
      const label = heroButton.querySelector('[data-speed-button-label]');
      if (label) label.textContent = busy ? '…' : 'GO';
    }
    $$('[data-action^="compare-speed-"]').forEach((button) => { button.disabled = busy; });
    renderSpeedOptions();
    renderSpeedServerControls();
  }

  function getSpeedLivePhaseLabel(phase) {
    const keys = {
      selection: 'speedLiveSelecting',
      'candidate-calibration': 'speedLiveComparingCandidates',
      latency: 'speedLiveLatency',
      calibration: 'speedLiveCalibration',
      download: 'speedLiveDownloading',
      upload: 'speedLiveUploading',
      fallback: 'speedLiveFallback',
      complete: 'speedLiveComplete',
    };
    return tr(keys[phase] || 'speedLoading');
  }

  function speedLiveRate(value) {
    return value == null || !Number.isFinite(Number(value)) ? '—' : `${number(value)} ${tr('speedMbit')}`;
  }

  function renderSpeedLiveGraph(live) {
    const width = 600;
    const xStart = 76;
    const xEnd = 590;
    const plotWidth = xEnd - xStart;
    const plotHeight = 37;
    const directions = [
      { key: 'download', label: tr('speedLiveDownload'), color: '#4b78e8', top: 13 },
      { key: 'upload', label: tr('speedLiveUpload'), color: '#27a47e', top: 91 },
    ];
    const rows = directions.map(({ key, label, color, top }) => {
      const samples = (live.samples[key] || []).filter((sample) => Number.isFinite(sample.mbps) && Number.isFinite(sample.elapsedMs));
      if (!live.running && Number.isFinite(live.finalMbps[key])) {
        const last = samples[samples.length - 1];
        const finalSample = { elapsedMs: Math.max(4500, last?.elapsedMs || 0), mbps: live.finalMbps[key] };
        if (last && finalSample.elapsedMs === last.elapsedMs) samples[samples.length - 1] = finalSample;
        else samples.push(finalSample);
      }
      const maximumMbps = Math.max(1, ...samples.map((sample) => sample.mbps)) * 1.12;
      const maxElapsedMs = Math.max(4500, ...samples.map((sample) => sample.elapsedMs));
      const points = samples.map((sample) => {
        const x = xStart + Math.max(0, Math.min(1, sample.elapsedMs / maxElapsedMs)) * plotWidth;
        const y = top + plotHeight - Math.max(0, Math.min(1, sample.mbps / maximumMbps)) * plotHeight;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      }).join(' ');
      const lastPoint = points.split(' ').at(-1)?.split(',') || [];
      const grid = [0, 0.5, 1].map((fraction) => {
        const y = top + fraction * plotHeight;
        return `<line x1="${xStart}" y1="${y.toFixed(1)}" x2="${xEnd}" y2="${y.toFixed(1)}" class="speed-live-grid-line"/>`;
      }).join('');
      return `${grid}<text x="2" y="${top + 12}" class="speed-live-series-label">${h(label)}</text><text x="2" y="${top + 27}" class="speed-live-scale-label">${h(number(maximumMbps, 0))}</text><text x="${xStart}" y="${top + plotHeight + 13}" class="speed-live-time-label">0 s</text><text x="${xEnd}" y="${top + plotHeight + 13}" text-anchor="end" class="speed-live-time-label">${h(number(maxElapsedMs / 1000, 1))} s</text>${points ? `<polyline points="${points}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>` : ''}${lastPoint.length === 2 ? `<circle cx="${lastPoint[0]}" cy="${lastPoint[1]}" r="3.5" fill="${color}"/>` : ''}`;
    }).join('');
    const hasSamples = directions.some(({ key }) => live.samples[key]?.length || Number.isFinite(live.finalMbps[key]));
    return `<svg class="speed-live-svg" viewBox="0 0 ${width} 174" role="img" aria-label="${h(tr('speedLiveChart'))}"><title>${h(tr('speedLiveChart'))}</title>${rows}${hasSamples ? '' : `<text x="${xStart}" y="86" class="speed-live-empty">${h(tr('speedLiveWaiting'))}</text>`}</svg>`;
  }

  function renderSpeedLive() {
    document.querySelectorAll('[data-speed-live]').forEach((element) => {
      const live = state.speedLive;
      if (!live) {
        element.innerHTML = '';
        return;
      }
      const elapsedSeconds = Math.max(0, (live.endedAt || Date.now()) - live.startedAt) / 1000;
      const currentLabel = live.running ? tr('speedLiveCurrent') : tr('speedLiveFinal');
      const lastDirectionLabel = live.currentDirection === 'download'
        ? tr('speedLiveDownload')
        : (live.currentDirection === 'upload' ? tr('speedLiveUpload') : tr('speedLiveTitle'));
      const currentValue = live.running ? live.currentMbps : live.finalMbps[live.currentDirection] ?? live.finalMbps.upload ?? live.finalMbps.download;
      const runPrefix = live.runTotal > 1 ? `${live.runIndex}/${live.runTotal} · ${live.runLabel || ''} ` : '';
      const candidatePhaseText = tr('speedLiveCandidateProgress', {
        index: live.candidateIndex || 1,
        total: live.candidateCount || 1,
        server: live.currentServerName || '—',
      });
      const phaseText = live.error || `${runPrefix}${live.phase === 'selection'
        ? `${getSpeedLivePhaseLabel(live.phase)}${Number.isFinite(live.totalServers) && live.totalServers > 0 ? ` ${live.checkedServers}/${live.totalServers}` : ''}`
        : (live.phase === 'candidate-calibration' ? candidatePhaseText : getSpeedLivePhaseLabel(live.phase))}`;
      const hasSelectionProgress = live.running && ['selection', 'candidate-calibration'].includes(live.phase)
        && Number.isFinite(live.totalServers) && live.totalServers > 0;
      const selectionProgress = hasSelectionProgress
        ? `<div class="speed-live-selection-progress"><span>${h(tr('speedSelectionProbeProgress', {
          checked: Math.min(live.checkedServers || 0, live.totalServers),
          total: live.totalServers,
          available: live.availableServers || 0,
        }))}</span><progress max="${Math.max(1, Math.floor(live.totalServers))}" value="${Math.max(0, Math.min(live.checkedServers || 0, live.totalServers))}">${Math.max(0, live.checkedServers || 0)}</progress></div>`
        : '';
      const stat = (label, value, extra = '') => `<article class="speed-live-stat"><span>${h(label)}</span><strong>${h(speedLiveRate(value))}</strong>${extra ? `<small>${h(extra)}</small>` : ''}</article>`;
      element.innerHTML = `<div class="speed-live-heading"><strong>${h(tr('speedLiveTitle'))}</strong><span class="${live.running ? 'is-active' : ''}">${h(phaseText)}</span></div>${selectionProgress}<div class="speed-live-summary"><article class="speed-live-stat speed-live-current"><span>${h(currentLabel)}</span><strong>${h(speedLiveRate(currentValue))}</strong><small>${h(live.running ? (live.currentDirection ? lastDirectionLabel : phaseText) : lastDirectionLabel)} · ${h(tr('speedLiveElapsed', { seconds: number(elapsedSeconds, 1) }))}</small></article>${stat(`${tr('speedLiveDownload')} · ${tr('speedLiveStart')}`, live.initialMbps.download)}${stat(`${tr('speedLiveDownload')} · ${tr('speedLiveFinal')}`, live.finalMbps.download)}${stat(`${tr('speedLiveUpload')} · ${tr('speedLiveStart')}`, live.initialMbps.upload)}${stat(`${tr('speedLiveUpload')} · ${tr('speedLiveFinal')}`, live.finalMbps.upload)}</div><div class="speed-live-chart-heading">${h(tr('speedLiveChart'))}</div>${renderSpeedLiveGraph(live)}`;
    });
  }

  function handleSpeedProgress(event) {
    const live = state.speedLive;
    if (!live || !event || typeof event !== 'object') return;
    live.phase = typeof event.phase === 'string' ? event.phase : live.phase;
    if (Number.isFinite(event.checkedServers)) live.checkedServers = event.checkedServers;
    if (Number.isFinite(event.totalServers)) live.totalServers = event.totalServers;
    if (Number.isFinite(event.availableServers)) live.availableServers = event.availableServers;
    if (Number.isFinite(event.candidateIndex)) live.candidateIndex = event.candidateIndex;
    if (Number.isFinite(event.candidateCount)) live.candidateCount = event.candidateCount;
    if (typeof event.serverName === 'string') live.currentServerName = event.serverName;
    if (event.phase === 'download' || event.phase === 'upload') {
      const direction = event.direction === 'upload' ? 'upload' : 'download';
      if (live.currentDirection !== direction) live.currentMbps = null;
      live.currentDirection = direction;
      if (Number.isFinite(event.currentMbps) && event.elapsedMs > 0) {
        live.currentMbps = Math.max(0, event.currentMbps);
        if (live.initialMbps[direction] == null && live.currentMbps > 0) live.initialMbps[direction] = live.currentMbps;
        live.samples[direction].push({ elapsedMs: Math.max(0, event.elapsedMs), mbps: live.currentMbps });
        live.samples[direction] = live.samples[direction].slice(-160);
      }
    } else if (event.phase === 'complete') {
      if (Number.isFinite(event.downloadMbps)) live.finalMbps.download = event.downloadMbps;
      if (Number.isFinite(event.uploadMbps)) live.finalMbps.upload = event.uploadMbps;
      if (live.runIndex >= live.runTotal) {
        live.running = false;
        live.endedAt = Date.now();
      } else {
        live.phase = 'selection';
        live.currentMbps = null;
        live.currentDirection = null;
        live.checkedServers = 0;
        live.totalServers = null;
      }
    }
    renderSpeedLive();
  }

  function startBrowserSpeedDiagnostics() {
    const device = typeof navigator !== 'undefined' ? navigator : {};
    const connection = device.connection || device.mozConnection || device.webkitConnection || null;
    const startedAt = performance.now();
    const intervalMs = 250;
    let nextExpected = startedAt + intervalMs;
    let maxEventLoopLagMs = 0;
    const startedHidden = Boolean(document.hidden);
    let hiddenDuring = startedHidden;
    const onVisibility = () => {
      if (document.hidden) hiddenDuring = true;
      nextExpected = performance.now() + intervalMs;
    };
    const timer = setInterval(() => {
      const now = performance.now();
      if (!document.hidden) maxEventLoopLagMs = Math.max(maxEventLoopLagMs, Math.max(0, now - nextExpected));
      nextExpected = now + intervalMs;
    }, intervalMs);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      return {
        hardwareConcurrency: Number.isFinite(device.hardwareConcurrency) ? device.hardwareConcurrency : null,
        deviceMemoryGb: Number.isFinite(device.deviceMemory) ? device.deviceMemory : null,
        connectionType: typeof connection?.effectiveType === 'string' ? connection.effectiveType.slice(0, 24) : null,
        downlinkMbps: Number.isFinite(connection?.downlink) ? connection.downlink : null,
        saveData: Boolean(connection?.saveData),
        startedHidden,
        hiddenDuring,
        maxEventLoopLagMs: Number.isFinite(maxEventLoopLagMs) ? maxEventLoopLagMs : 0,
        elapsedMs: Math.max(0, performance.now() - startedAt),
      };
    };
  }

  function confidenceInterval95(values) {
    const samples = values.filter(Number.isFinite);
    if (samples.length < 2) return null;
    const mean = samples.reduce((total, value) => total + value, 0) / samples.length;
    const variance = samples.reduce((total, value) => total + ((value - mean) ** 2), 0) / (samples.length - 1);
    const margin = 1.96 * Math.sqrt(variance / samples.length);
    return { low: Math.max(0, mean - margin), high: mean + margin, n: samples.length, method: 'normal-approximation' };
  }

  function summarizeSpeedRateSamples(samples) {
    const rates = (Array.isArray(samples) ? samples : []).map((sample) => sample?.mbps).filter(Number.isFinite);
    const p50 = percentile(rates, 50);
    const drops = p50 > 0 ? rates.filter((rate) => rate < p50 * 0.5).length : 0;
    return {
      p10Mbps: percentile(rates, 10),
      p50Mbps: p50,
      p90Mbps: percentile(rates, 90),
      dropCount: drops,
      dropPercent: rates.length ? (drops / rates.length) * 100 : null,
      meanConfidenceInterval95: confidenceInterval95(rates),
    };
  }

  function aggregateSpeedResults(results) {
    const values = (key) => results.map((result) => result?.[key]).filter(Number.isFinite);
    const range = (samples) => samples.length ? {
      min: Math.min(...samples),
      max: Math.max(...samples),
      median: median(samples),
      p10: percentile(samples, 10),
      p90: percentile(samples, 90),
      ci95: confidenceInterval95(samples),
      sampleCount: samples.length,
    } : null;
    const downloadRange = range(values('downloadMbps'));
    const uploadRange = range(values('uploadMbps'));
    const latencyRange = range(values('latencyMs'));
    const pingRange = range(results.map((result) => result.icmpPing?.ms).filter(Number.isFinite));
    const sum = (key) => results.reduce((total, result) => total + (Number.isFinite(result?.[key]) ? result[key] : 0), 0);
    const mergeTransfer = (key) => {
      const sampleRange = key === 'download' ? downloadRange : uploadRange;
      const relevantErrors = results
        .filter((item) => !sampleRange || Number.isFinite(item[`${key}Mbps`]))
        .map((item) => item[key]?.error)
        .filter(Boolean);
      return {
        ...(results[0]?.[key] || {}),
        ok: sampleRange !== null,
        bytes: sum(`${key}Bytes`),
        completedStreams: results.reduce((total, result) => total + (result[key]?.completedStreams || 0), 0),
        streams: results.reduce((total, result) => total + (result[key]?.streams || 0), 0),
        targetBytes: results.reduce((total, result) => total + (result[key]?.targetBytes || 0), 0),
        mbps: sampleRange?.median ?? null,
        timeSamples: results.flatMap((result) => Array.isArray(result[key]?.timeSamples) ? result[key].timeSamples : []),
        percentiles: summarizeSpeedRateSamples(results.flatMap((result) => Array.isArray(result[key]?.timeSamples) ? result[key].timeSamples : [])),
        error: relevantErrors[0] || null,
      };
    };
    const mergeLatency = (key, sampleRange) => ({
      ...(results[0]?.latency?.[key] || {}),
      ms: sampleRange?.median ?? null,
      samplesMs: results.map((result) => result.latency?.[key]?.ms).filter(Number.isFinite),
      ok: sampleRange !== null,
      error: sampleRange ? null : (results[0]?.latency?.[key]?.error || 'NETWORK_ERROR'),
    });
    const result = results[0] || {};
    const maxEventLoopLagMs = Math.max(0, ...results.map((item) => item.clientDiagnostics?.maxEventLoopLagMs || 0));
    return {
      ...result,
      checkedAt: new Date().toISOString(),
      latencyMs: latencyRange?.median ?? null,
      downloadMbps: downloadRange?.median ?? null,
      uploadMbps: uploadRange?.median ?? null,
      downloadBytes: sum('downloadBytes'),
      uploadBytes: sum('uploadBytes'),
      totalDataBytes: sum('totalDataBytes'),
      dataLimitBytes: state.speedDataLimitMb * 1_000_000,
      budgetBytes: state.speedDataLimitMb * 1_000_000,
      maxDataMb: state.speedDataLimitMb,
      repeatCount: results.length,
      repeatRange: results.length > 1 ? { download: downloadRange, upload: uploadRange, latency: latencyRange } : null,
      repeatConfidenceIntervals: results.length > 1 ? { download: downloadRange?.ci95 || null, upload: uploadRange?.ci95 || null, latency: latencyRange?.ci95 || null } : null,
      serverCpuPercent: median(results.map((item) => item.serverCpuPercent).filter(Number.isFinite)),
      icmpPing: {
        ...(result.icmpPing || {}),
        ms: pingRange?.median ?? null,
        reachable: pingRange !== null,
      },
      latency: {
        ...(result.latency || {}),
        ms: latencyRange?.median ?? null,
        baselineMs: latencyRange?.median ?? null,
        samplesMs: results.map((item) => item.latencyMs).filter(Number.isFinite),
        underDownloadLoad: mergeLatency('underDownloadLoad', range(results.map((item) => item.latency?.underDownloadLoad?.ms).filter(Number.isFinite))),
        underUploadLoad: mergeLatency('underUploadLoad', range(results.map((item) => item.latency?.underUploadLoad?.ms).filter(Number.isFinite))),
        afterLoad: mergeLatency('afterLoad', range(results.map((item) => item.latency?.afterLoad?.ms).filter(Number.isFinite))),
      },
      download: mergeTransfer('download'),
      upload: mergeTransfer('upload'),
      clientDiagnostics: {
        ...(result.clientDiagnostics || {}),
        hiddenDuring: results.some((item) => item.clientDiagnostics?.hiddenDuring),
        routeChanged: results.some((item) => item.clientDiagnostics?.routeChanged || item.routeChanged),
        maxEventLoopLagMs,
      },
    };
  }

  async function readNetworkRouteSignature() {
    try {
      const profile = await requestGetJson('/api/network-routes', 8000);
      return JSON.stringify({ interfaceName: profile.interfaceName || null, routes: profile.routes || null });
    } catch {
      return null;
    }
  }

  function makeSpeedTestBody(plan, selectedServerId, budgetBytes) {
    const location = getApproximateSpeedLocation();
    const coordinates = Number.isFinite(location?.latitude) && Number.isFinite(location?.longitude)
      ? { latitude: location.latitude, longitude: location.longitude }
      : null;
    const selected = Object.hasOwn(plan, 'selectedServerId')
      ? plan.selectedServerId
      : (state.selectedSpeedServerId === 'auto' ? null : state.selectedSpeedServerId);
    const customServerUrl = state.speedCustomServerUrl.trim() || null;
    return {
      selectedServerId: customServerUrl ? null : (selectedServerId ?? selected),
      location: coordinates,
      ipFamily: plan.ipFamily ?? state.speedIpFamily,
      streamCount: plan.streamCount ?? state.speedStreamCount,
      maxDataMb: state.speedDataLimitMb,
      ...(Number.isSafeInteger(budgetBytes) ? { budgetBytes } : {}),
      speedMode: state.speedMode,
      fullDuplex: state.speedFullDuplex,
      sourceAddress: state.speedSourceAddress || null,
      customServerUrl,
    };
  }

  async function runSpeedPlans(button, plans, mode = 'repeat', metadata = {}) {
    if (state.speedTestRunning || !Array.isArray(plans) || plans.length === 0) return;
    state.speedTestRunning = true;
    state.speedComparison = null;
    state.speedLive = {
      running: true,
      phase: 'selection',
      startedAt: Date.now(),
      currentMbps: null,
      currentDirection: null,
      initialMbps: { download: null, upload: null },
      finalMbps: { download: null, upload: null },
      samples: { download: [], upload: [] },
      checkedServers: 0,
      totalServers: null,
      availableServers: 0,
      candidateIndex: null,
      candidateCount: null,
      currentServerName: null,
      runIndex: 1,
      runTotal: plans.length,
      runLabel: plans[0]?.label || '',
      endedAt: null,
      error: null,
    };
    setSpeedControlsBusy(true);
    renderSpeedLive();
    renderSpeedComparison();
    const liveRefreshTimer = setInterval(renderSpeedLive, 1000);
    const entries = [];
    let remainingTrafficBytes = state.speedDataLimitMb * 1_000_000;
    let budgetExhausted = false;
    const shouldPinServer = mode === 'repeat' || mode === 'streams';
    let pinnedServerId = shouldPinServer && state.selectedSpeedServerId !== 'auto' ? state.selectedSpeedServerId : null;
    try {
      const initialRouteSignature = await readNetworkRouteSignature();
      for (let index = 0; index < plans.length; index += 1) {
        const plan = plans[index];
        const requestBudgetBytes = Math.floor(remainingTrafficBytes / (plans.length - index));
        if (requestBudgetBytes < 5_000_000) {
          budgetExhausted = true;
          for (let skipped = index; skipped < plans.length; skipped += 1) {
            entries.push({ label: plans[skipped].label || `${skipped + 1}`, result: null, error: tr('speedBudgetRunEmpty'), serverId: plans[skipped].selectedServerId || null });
          }
          break;
        }
        state.speedLive.runIndex = index + 1;
        state.speedLive.runLabel = plan.label || '';
        state.speedLive.phase = 'selection';
        state.speedLive.currentMbps = null;
        state.speedLive.currentDirection = null;
        state.speedLive.initialMbps = { download: null, upload: null };
        state.speedLive.finalMbps = { download: null, upload: null };
        state.speedLive.samples = { download: [], upload: [] };
        state.speedLive.checkedServers = 0;
        state.speedLive.totalServers = null;
        state.speedLive.availableServers = 0;
        state.speedLive.candidateIndex = null;
        state.speedLive.candidateCount = null;
        state.speedLive.currentServerName = null;
        state.speedLive.error = null;
        renderSpeedLive();
        setSpeedStatus(`${plan.label || tr('speedTitle')} · ${index + 1}/${plans.length} · ${tr('speedLoading')}`);
        const stopDiagnostics = startBrowserSpeedDiagnostics();
        let result = null;
        let error = null;
        let requestTrafficBytes = 0;
        try {
          const planServerId = Object.hasOwn(plan, 'selectedServerId')
            ? plan.selectedServerId
            : (shouldPinServer ? pinnedServerId : null);
          const body = makeSpeedTestBody(plan, planServerId, requestBudgetBytes);
          result = await requestSpeedTestStream(body, (progress) => {
            handleSpeedProgress(progress);
            if (Number.isFinite(progress?.trafficBytesUsed)) requestTrafficBytes = Math.max(requestTrafficBytes, progress.trafficBytesUsed);
          }, 180_000);
        } catch (caught) {
          error = caught?.message || tr('actionFailed');
        }
        const clientDiagnostics = stopDiagnostics();
        const routeAfterSignature = await readNetworkRouteSignature();
        const routeChanged = Boolean(initialRouteSignature && routeAfterSignature && initialRouteSignature !== routeAfterSignature);
        if (result) {
          const consumed = Math.max(requestTrafficBytes, Number.isFinite(result.totalDataBytes) ? result.totalDataBytes : 0);
          remainingTrafficBytes = Math.max(0, remainingTrafficBytes - consumed);
          result.clientDiagnostics = { ...clientDiagnostics, routeChanged };
          result.routeChanged = routeChanged;
          entries.push({ label: plan.label || `${index + 1}`, result, error: null, serverId: result.serverId });
          if (shouldPinServer && !Object.hasOwn(plan, 'selectedServerId') && !pinnedServerId
            && result.serverSelection !== 'cloudflare-anycast-fallback'
            && typeof result.serverId === 'string' && result.serverId) {
            pinnedServerId = result.serverId;
          }
        } else {
          remainingTrafficBytes = Math.max(0, remainingTrafficBytes - requestTrafficBytes);
          entries.push({ label: plan.label || `${index + 1}`, result: null, error, serverId: plan.selectedServerId || null });
        }
      }
      const successes = entries.filter((entry) => entry.result).map((entry) => entry.result);
      const totalTrafficBudgetBytes = state.speedDataLimitMb * 1_000_000;
      const totalTrafficBytesUsed = Math.max(0, totalTrafficBudgetBytes - remainingTrafficBytes);
      if (!successes.length) {
        if (mode !== 'repeat') {
          state.speedComparison = { mode, entries, ...metadata, totalTrafficBudgetBytes, totalTrafficBytesUsed };
          renderSpeedComparison();
        }
        throw new Error(entries[0]?.error || tr('actionFailed'));
      }
      if (mode === 'repeat') {
        const aggregated = aggregateSpeedResults(successes);
        aggregated.totalDataBytes = totalTrafficBytesUsed;
        aggregated.dataLimitBytes = totalTrafficBudgetBytes;
        aggregated.budgetBytes = totalTrafficBudgetBytes;
        aggregated.maxDataMb = state.speedDataLimitMb;
        aggregated.serverRotation = [...new Set(successes.map((item) => getSpeedServerName(item) || item.serverName).filter(Boolean))];
        addSpeedHistory(aggregated);
        if (budgetExhausted) {
          setSpeedStatus(tr(successes.length ? 'speedBudgetRunPartial' : 'speedBudgetRunEmpty', {
            count: successes.length,
            total: plans.length,
          }), !successes.length);
        } else {
          const rotationNote = aggregated.serverRotation.length > 1
            ? ` · ${tr('speedServerAlternation', { servers: aggregated.serverRotation.join(' ↔ ') })}`
            : '';
          setSpeedStatus(successes.length < plans.length
            ? tr('speedRepeatPartial', { count: successes.length, total: plans.length, time: dateTime(aggregated.checkedAt) })
            : (successes.length > 1
              ? `${tr('speedRepeatComplete', { count: successes.length, time: dateTime(aggregated.checkedAt) })}${rotationNote}`
              : tr('speedTestComplete', { time: dateTime(aggregated.checkedAt) })));
        }
      } else {
        state.speedComparison = { mode, entries, ...metadata, totalTrafficBudgetBytes, totalTrafficBytesUsed };
        for (const entry of entries) {
          if (entry.result) addSpeedHistory(entry.result, { display: false, label: entry.label });
        }
        state.speedResult = successes[0];
        state.speedLive.running = false;
        state.speedLive.endedAt = Date.now();
        state.speedLive.phase = 'complete';
        state.speedLive.currentDirection = 'upload';
        state.speedLive.finalMbps.download = successes[0].downloadMbps;
        state.speedLive.finalMbps.upload = successes[0].uploadMbps;
        renderSpeedLive();
        renderSpeedResults();
        renderSpeedOptions();
        renderSpeedComparison();
        setSpeedStatus(budgetExhausted
          ? tr('speedBudgetRunPartial', { count: successes.length, total: plans.length })
          : tr('speedComparisonComplete', { time: dateTime(new Date().toISOString()) }), budgetExhausted && successes.length === 0);
      }
    } catch (error) {
      if (state.speedLive) {
        state.speedLive.running = false;
        state.speedLive.endedAt = Date.now();
        state.speedLive.phase = 'error';
        state.speedLive.error = error.message || tr('actionFailed');
        renderSpeedLive();
      }
      const totalTrafficBudgetBytes = state.speedDataLimitMb * 1_000_000;
      const totalTrafficBytesUsed = Math.max(0, totalTrafficBudgetBytes - remainingTrafficBytes);
      setSpeedStatus(`${error.message || tr('actionFailed')} · ${tr('speedComparisonTrafficBudget', {
        used: number(totalTrafficBytesUsed / 1_000_000, 2),
        budget: number(totalTrafficBudgetBytes / 1_000_000, 2),
      })}`, true);
      if (state.selectedSpeedServerId !== 'auto') loadSpeedTestServers(state.speedIpFamily);
    } finally {
      clearInterval(liveRefreshTimer);
      state.speedTestRunning = false;
      setSpeedControlsBusy(false);
      renderSpeedOptions();
    }
  }

  async function runSpeedTest(button) {
    const customServerUrl = state.speedCustomServerUrl.trim();
    if (customServerUrl) {
      let customUrl;
      try { customUrl = new URL(customServerUrl); } catch { customUrl = null; }
      if (!customUrl || customUrl.protocol !== 'https:' || customUrl.username || customUrl.password) {
        setSpeedStatus(tr('speedCustomRequiresHttps'), true);
        return;
      }
    }
    if (!customServerUrl && state.selectedSpeedServerId !== 'auto'
      && state.speedServersFamily === state.speedIpFamily
      && state.speedServersCheckedAt
      && !state.speedServers.some((server) => server.id === state.selectedSpeedServerId)) {
      setSpeedStatus(tr('speedManualUnavailable'), true);
      return;
    }
    const count = state.speedRepeatCount;
    const label = app.getLanguage() === 'en' ? 'Pass' : 'Проход';
    const rotation = !customServerUrl && state.selectedSpeedServerId === 'auto'
      && state.speedServersFamily === state.speedIpFamily
      ? state.speedServers.slice(0, Math.min(2, count))
      : [];
    const plans = Array.from({ length: count }, (_, index) => {
      const server = rotation.length > 1 ? rotation[index % rotation.length] : null;
      const passLabel = count > 1 ? `${label} ${index + 1}` : tr('speedTitle');
      return {
        label: server ? `${passLabel} · ${getSpeedServerName(server) || server.name}` : passLabel,
        ...(server ? { selectedServerId: server.id } : {}),
        ipFamily: state.speedIpFamily,
        streamCount: state.speedStreamCount,
      };
    });
    return runSpeedPlans(button, plans, 'repeat');
  }

  async function runSpeedComparison(button, comparisonMode) {
    if (state.speedTestRunning) return;
    if (comparisonMode === 'servers' && state.speedCustomServerUrl.trim()) {
      setSpeedStatus(tr('speedCustomServerCompareDisabled'), true);
      return;
    }
    if (comparisonMode === 'families' && state.speedSourceAddress) {
      setSpeedStatus(tr('speedFamilyCompareSource'), true);
      return;
    }
    let plans = [];
    const metadata = {};
    if (comparisonMode === 'streams') {
      plans = [
        { label: tr('speedStreamOne'), streamCount: 1, ipFamily: state.speedIpFamily },
        { label: tr('speedStreamFour'), streamCount: 4, ipFamily: state.speedIpFamily },
      ];
    } else if (comparisonMode === 'families') {
      let commonServer = null;
      if (state.speedCustomServerUrl.trim()) {
        metadata.note = tr('speedFamilyCustomServer');
      } else {
        try {
          const catalog = await requestGetJson('/api/speed-test/catalog', 10_000);
          const currentlyReachable = state.speedServersFamily === state.speedIpFamily
            ? state.speedServers.find((server) => server.available === true)
            : null;
          commonServer = currentlyReachable || (catalog.servers || []).find((server) => typeof server.id === 'string') || null;
        } catch {
          commonServer = null;
        }
        metadata.note = commonServer
          ? tr('speedFamilyCommonServer', { server: getSpeedServerName(commonServer) || commonServer.name })
          : tr('speedFamilyDifferentServers');
      }
      plans = [
        { label: 'IPv4', ...(commonServer ? { selectedServerId: commonServer.id } : {}), ipFamily: 4, streamCount: state.speedStreamCount },
        { label: 'IPv6', ...(commonServer ? { selectedServerId: commonServer.id } : {}), ipFamily: 6, streamCount: state.speedStreamCount },
      ];
    } else if (comparisonMode === 'servers') {
      const servers = state.speedServersFamily === state.speedIpFamily
        ? state.speedServers.filter((server) => server?.available === true).slice(0, 2)
        : [];
      if (servers.length < 2) {
        try {
          const catalog = await requestGetJson('/api/speed-test/catalog', 10_000);
          const seen = new Set(servers.map((server) => server.id));
          for (const server of catalog.servers || []) {
            if (typeof server.id !== 'string' || seen.has(server.id)) continue;
            servers.push(server);
            seen.add(server.id);
            if (servers.length === 2) break;
          }
        } catch {
          // The following validation shows a localized message if the catalog is unavailable.
        }
      }
      if (servers.length < 2) {
        setSpeedStatus(tr('speedCompareNeedsServers'), true);
        return;
      }
      const ordered = [servers[0], servers[1], servers[1], servers[0]];
      plans = ordered.map((server, index) => ({
        label: `${index + 1}. ${getSpeedServerName(server) || server.name}`,
        selectedServerId: server.id,
        ipFamily: state.speedIpFamily,
        streamCount: state.speedStreamCount,
      }));
    }
    if (!plans.length) return;
    return runSpeedPlans(button, plans, comparisonMode, metadata);
  }

  function renderMonitor() {
    const enabled = $('#monitorEnabled');
    const interval = $('#monitorInterval');
    const latency = $('#monitorLatencyThreshold');
    const availability = $('#monitorAvailabilityThreshold');
    if (!enabled || !interval || !latency || !availability) return;
    enabled.checked = state.monitor.enabled;
    interval.value = String(state.monitor.intervalSeconds);
    latency.value = String(state.monitor.latencyThresholdMs);
    availability.value = String(state.monitor.minimumAvailability);
    const notificationStatus = $('#monitorPermissionStatus');
    if (notificationStatus) notificationStatus.textContent = getNotificationStatus();
    const status = $('#monitorStatus');
    if (status) {
      const intervalLabel = state.monitor.intervalSeconds < 60
        ? `${state.monitor.intervalSeconds} s`
        : `${state.monitor.intervalSeconds / 60} min`;
      status.textContent = state.monitor.enabled ? tr('monitorStatusOn', { interval: intervalLabel }) : tr('monitorStatusOff');
      status.classList.toggle('is-active', state.monitor.enabled);
    }
  }

  function getNotificationStatus() {
    if (!('Notification' in window)) return tr('monitorUnsupported');
    if (Notification.permission === 'granted') return tr('monitorPermissionGranted');
    if (Notification.permission === 'denied') return tr('monitorPermissionDenied');
    return tr('monitorPermissionDefault');
  }

  function setMonitoring(enabled) {
    if (enabled && !state.monitor.enabled) {
      const current = app.getSettings();
      state.monitor.previousAutoRun = current.autoRun;
      state.monitor.previousInterval = current.intervalSeconds;
    }
    state.monitor.enabled = Boolean(enabled);
    if (state.monitor.enabled) {
      app.setAutoRun(true, state.monitor.intervalSeconds);
    } else if (state.monitor.previousAutoRun !== null) {
      app.setAutoRun(state.monitor.previousAutoRun, state.monitor.previousInterval);
      state.monitor.previousAutoRun = null;
      state.monitor.previousInterval = null;
      state.monitor.alertActive = false;
    }
    renderMonitor();
    saveMonitor();
  }

  function updateMonitorSettings() {
    const interval = Number($('#monitorInterval')?.value);
    const latency = Number($('#monitorLatencyThreshold')?.value);
    const availability = Number($('#monitorAvailabilityThreshold')?.value);
    if ([30, 60, 120, 300].includes(interval)) state.monitor.intervalSeconds = interval;
    state.monitor.latencyThresholdMs = clamp(latency, 0, 60_000, state.monitor.latencyThresholdMs);
    state.monitor.minimumAvailability = clamp(availability, 0, 100, state.monitor.minimumAvailability);
    if (state.monitor.enabled) app.setAutoRun(true, state.monitor.intervalSeconds);
    renderMonitor();
    saveMonitor();
  }

  function checkMonitor(summary) {
    if (!state.monitor.enabled || summary.dnsTested === 0) return;
    const latencyBad = state.monitor.latencyThresholdMs > 0 && summary.dnsP50 != null && summary.dnsP50 > state.monitor.latencyThresholdMs;
    const availabilityBad = summary.dnsAvailabilityPercent != null && summary.dnsAvailabilityPercent < state.monitor.minimumAvailability;
    const alert = latencyBad || availabilityBad;
    if (!alert) {
      if (state.monitor.alertActive) {
        state.monitor.alertActive = false;
        saveMonitor();
      }
      return;
    }
    if (state.monitor.alertActive) return;
    state.monitor.alertActive = true;
    saveMonitor();
    const details = [];
    if (availabilityBad) details.push(tr('monitorAlertAvailability', {
      responded: summary.dnsAvailable,
      total: summary.dnsTested,
      percent: number(summary.dnsAvailabilityPercent, 0),
    }));
    if (latencyBad) details.push(tr('monitorAlertLatency', { latency: number(summary.dnsP50) }));
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        const notification = new Notification(tr('monitorAlertTitle'), { body: details.join(' ') });
        notification.onclick = () => window.focus();
      } catch {
        setNotice('monitorStatus', `${details.join(' ')} ${getNotificationStatus()}`, true);
      }
    } else {
      setNotice('monitorStatus', `${details.join(' ')} ${getNotificationStatus()}`, true);
    }
  }

  async function requestNotificationPermission() {
    if (!('Notification' in window)) {
      renderMonitor();
      return;
    }
    try {
      await Notification.requestPermission();
    } catch {
      // The browser can deny or omit permission prompts; show its current state.
    }
    renderMonitor();
  }

  async function openSupportReport() {
    state.pendingReportPreview = true;
    if (app.openDiagnostics) await app.openDiagnostics();
  }

  function handleClick(event) {
    const tab = event.target.closest('[data-adv-tab]');
    if (tab) {
      setTab(tab.dataset.advTab);
      return;
    }
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    if (action === 'clear-history') {
      if (!window.confirm(tr('historyClearConfirm'))) return;
      state.history = { runs: [], speedTests: [] };
      const saved = saveHistory();
      renderHistory();
      if (saved) setNotice('historyStatus', tr('historyCleared'));
    } else if (action === 'secure-test') runSecureDnsTest(button);
    else if (action === 'dnssec-test') runDnssecTest(button);
    else if (action === 'domain-audit') runDomainAudit(button);
    else if (action === 'domain-failover') runDomainFailover(button);
    else if (action === 'domain-axfr') runDomainAxfr(button);
    else if (action === 'domain-environment') runDomainEnvironment(button);
    else if (action === 'domain-watch-now') takeDomainSnapshot();
    else if (action === 'domain-watch-notifications') requestDomainWatchNotifications();
    else if (action === 'domain-watch-export') exportDomainWatchLog();
    else if (action === 'domain-export-package') exportAnonymizedDiagnosticBundle();
    else if (action === 'family-test') runFamilyTest(button);
    else if (action === 'trace-route') runRouteTrace(button);
    else if (action === 'ping-run') runPingLab(button);
    else if (action === 'ping-stop') stopPingLab();
    else if (action === 'ping-refresh') loadPingTargets();
    else if (action === 'ping-notification-permission') requestPingNotificationPermission();
    else if (action === 'ping-export-events') exportPingLabEvents();
    else if (action === 'repeat-speed-test') runSpeedTest(button);
    else if (action === 'compare-speed-streams') runSpeedComparison(button, 'streams');
    else if (action === 'compare-speed-families') runSpeedComparison(button, 'families');
    else if (action === 'compare-speed-servers') runSpeedComparison(button, 'servers');
    else if (action === 'save-profile') saveCurrentProfile();
    else if (action === 'export-profiles') exportProfiles();
    else if (action === 'load-profile') loadProfile(button.dataset.profileId);
    else if (action === 'delete-profile') deleteProfile(button.dataset.profileId);
    else if (action === 'notification-permission') requestNotificationPermission();
    else if (action === 'open-report') openSupportReport();
  }

  function resetAxfrConsent() {
    const confirmation = $('#domainAxfrConfirmed');
    const button = $('[data-action="domain-axfr"]');
    if (confirmation) confirmation.checked = false;
    if (button) button.disabled = true;
    state.domainTools.axfr = null;
    renderDomainAxfr();
    setNotice('domainAxfrStatus', '');
  }

  function handleDomainInput(event) {
    const target = event.target;
    if (!target.matches('[data-domain-field]')) return;
    const key = target.dataset.domainField;
    const form = state.domainTools.form;
    const previous = form[key];
    form[key] = String(target.value || '').slice(0, key === 'failoverResolvers' ? 400 : 253);
    if (key === 'axfrDomain' && form[key] !== previous) resetAxfrConsent();
    if (key === 'domain' && (!form.axfrDomain || form.axfrDomain === previous)) {
      const axfrChanged = form.axfrDomain !== form.domain;
      form.axfrDomain = form.domain;
      const axfrInput = $('#domainAxfrDomain');
      if (axfrInput) axfrInput.value = form.axfrDomain;
      if (axfrChanged) resetAxfrConsent();
    }
  }

  function handleChange(event) {
    const target = event.target;
    if (target.matches('[data-domain-field]')) {
      handleDomainInput(event);
      return;
    } else if (target.id === 'domainWatchEnabled') {
      setDomainWatchEnabled(target.checked);
    } else if (target.id === 'domainWatchInterval') {
      state.domainTools.watch.intervalMinutes = [5, 15, 60, 360].includes(Number(target.value)) ? Number(target.value) : 60;
      state.domainTools.watch.nextAt = state.domainTools.watch.enabled ? Date.now() + state.domainTools.watch.intervalMinutes * 60_000 : null;
      saveDomainWatch();
      renderDomainWatch();
      armDomainWatch();
    } else if (target.id === 'domainAxfrConfirmed') {
      const button = $('[data-action="domain-axfr"]');
      if (button) button.disabled = !target.checked;
    } else if (target.matches('[data-speed-option]')) {
      const previousFamily = state.speedIpFamily;
      if (target.dataset.speedOption === 'ipFamily') state.speedIpFamily = ['auto', '4', '6'].includes(target.value) ? target.value : 'auto';
      else if (target.dataset.speedOption === 'streamCount') state.speedStreamCount = [1, 4, 8].includes(Number(target.value)) ? Number(target.value) : 4;
      else if (target.dataset.speedOption === 'maxDataMb') state.speedDataLimitMb = [25, 100, 360].includes(Number(target.value)) ? Number(target.value) : 100;
      else if (target.dataset.speedOption === 'repeatCount') state.speedRepeatCount = [1, 3].includes(Number(target.value)) ? Number(target.value) : 1;
      else if (target.dataset.speedOption === 'speedMode') state.speedMode = ['quick', 'standard', 'accurate'].includes(target.value) ? target.value : 'standard';
      if (previousFamily !== state.speedIpFamily) renderSourceAddressOptions();
      saveSpeedOptions();
      renderSpeedOptions();
      if (previousFamily !== state.speedIpFamily) loadSpeedTestServers(state.speedIpFamily);
    } else if (target.matches('[data-ping-target]')) {
      if (target.checked) {
        if (state.pingLab.targets.length >= 4) { target.checked = false; return; }
        state.pingLab.targets = [...state.pingLab.targets, target.dataset.pingTarget];
      } else {
        state.pingLab.targets = state.pingLab.targets.filter((address) => address !== target.dataset.pingTarget);
      }
      savePingLab();
      renderPingTargets();
    } else if (target.matches('[data-secure-provider]')) {
      if (target.checked) state.secureProviderIds.add(target.dataset.secureProvider);
      else state.secureProviderIds.delete(target.dataset.secureProvider);
    } else if (['pingDuration', 'pingFamily', 'pingPacketSize', 'pingSourceAddress', 'pingDontFragment', 'pingCheckRateLimit', 'pingCheckMtu', 'pingIncludeTrace', 'pingAlertP95', 'pingAlertLoss'].includes(target.id)) {
      if (target.id === 'pingDuration') state.pingLab.durationSec = [30, 60, 120].includes(Number(target.value)) ? Number(target.value) : 30;
      else if (target.id === 'pingFamily') {
        state.pingLab.family = ['auto', '4', '6', 'compare'].includes(target.value) ? target.value : 'auto';
        if (state.pingLab.family === 'compare') state.pingLab.sourceAddress = '';
        renderSourceAddressOptions();
      } else if (target.id === 'pingPacketSize') state.pingLab.packetSize = clamp(Number(target.value), 32, 1472, 56);
      else if (target.id === 'pingSourceAddress') state.pingLab.sourceAddress = target.value || '';
      else if (target.id === 'pingDontFragment') state.pingLab.dontFragment = Boolean(target.checked);
      else if (target.id === 'pingCheckRateLimit') state.pingLab.includeRateLimit = Boolean(target.checked);
      else if (target.id === 'pingCheckMtu') state.pingLab.includeMtuSweep = Boolean(target.checked);
      else if (target.id === 'pingIncludeTrace') state.pingLab.includeTrace = Boolean(target.checked);
      else if (target.id === 'pingAlertP95') state.pingLab.alertP95Ms = clamp(Number(target.value), 0, 60_000, 150);
      else if (target.id === 'pingAlertLoss') state.pingLab.alertLossPercent = clamp(Number(target.value), 0, 100, 10);
      savePingLab();
      renderPingLabControls();
    } else if (target.id === 'speedFullDuplex') {
      state.speedFullDuplex = Boolean(target.checked);
      saveSpeedOptions();
    } else if (target.id === 'speedSourceAddress') {
      state.speedSourceAddress = target.value || '';
      saveSpeedOptions();
      loadSpeedTestServers(state.speedIpFamily);
    } else if (target.id === 'speedCustomServerUrl') {
      state.speedCustomServerUrl = String(target.value || '').trim().slice(0, 512);
      target.value = state.speedCustomServerUrl;
      saveSpeedOptions();
      renderSpeedOptions();
      renderSpeedServerControls();
    } else if (target.id === 'speedScheduleEnabled' || target.id === 'speedScheduleInterval') {
      updateSpeedSchedule();
    } else if (target.id === 'monitorEnabled') {
      setMonitoring(target.checked);
    } else if (['monitorInterval', 'monitorLatencyThreshold', 'monitorAvailabilityThreshold'].includes(target.id)) {
      updateMonitorSettings();
    } else if (target.id === 'profileImportFile') {
      const file = target.files?.[0];
      importProfiles(file).finally(() => { target.value = ''; });
    }
  }

  function handleKeyDown(event) {
    const tab = event.target.closest('[data-adv-tab]');
    if (!tab || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const index = TAB_KEYS.indexOf(tab.dataset.advTab);
    let next = index;
    if (event.key === 'ArrowLeft') next = (index + TAB_KEYS.length - 1) % TAB_KEYS.length;
    else if (event.key === 'ArrowRight') next = (index + 1) % TAB_KEYS.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = TAB_KEYS.length - 1;
    const button = $(`[data-adv-tab="${TAB_KEYS[next]}"]`);
    setTab(TAB_KEYS[next]);
    button?.focus();
  }

  function renderSecureFormDefaults() {
    const settings = app.getSettings();
    const domain = $('#secureDnsDomain');
    const type = $('#secureDnsRecordType');
    if (domain) domain.value = settings.domain || 'example.com';
    if (type && ['A', 'AAAA', 'MX', 'TXT', 'CNAME', 'NS'].includes(settings.recordType)) type.value = settings.recordType;
  }

  function renderStaticResults() {
    renderSecureResults();
    renderDnssecResults();
    renderFamilyResults();
    renderRouteResults();
    renderSpeedResults();
    renderSpeedLive();
  }

  root.addEventListener('click', handleClick);
  document.getElementById('heroSpeedTestButton')?.addEventListener('click', (event) => runSpeedTest(event.currentTarget));
  document.addEventListener('click', (event) => {
    const refreshServers = event.target.closest('[data-action="refresh-speed-servers"]');
    if (refreshServers) {
      loadSpeedTestServers();
      return;
    }
    if (!event.target.closest('[data-open-secure-dns]')) return;
    setTab('secure');
    root.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  document.addEventListener('change', (event) => {
    if (event.target.matches('[data-speed-server-select]')) setSelectedSpeedServer(event.target.value);
  });
  root.addEventListener('input', handleDomainInput);
  root.addEventListener('change', handleChange);
  root.addEventListener('keydown', handleKeyDown);
  window.addEventListener('dnspulse:test-complete', (event) => recordDnsRun(event.detail || {}));
  window.addEventListener('dnspulse:servers-change', () => {
    renderTraceTargets();
    renderPingTargets();
  });
  window.addEventListener('dnspulse:approximate-location', () => loadSpeedTestServers(state.speedIpFamily));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (state.speedSchedule.enabled) armSpeedSchedule();
    if (state.domainTools.watch.enabled && state.domainTools.watch.nextAt <= Date.now() && !state.domainTools.watch.running) takeDomainSnapshot();
  });
  window.addEventListener('dnspulse:diagnostics-complete', () => {
    if (!state.pendingReportPreview) return;
    state.pendingReportPreview = false;
    app.openSupportReportPreview?.();
  });
  window.addEventListener('dnspulse:language-change', () => {
    const current = state.activeTab;
    renderSuite();
    renderSecureFormDefaults();
    setTab(current);
    renderSpeedServerControls();
    renderSpeedResults();
    renderSpeedLive();
  });

  loadPersistentState();
  renderSuite();
  renderSecureFormDefaults();
  const footer = document.querySelector('.page-footer');
  if (footer) footer.before(root);
  else document.querySelector('main')?.append(root);
  renderSpeedServerControls();
  loadPingTargets().then(() => {
    if (app.isExternalIpChecked?.()) loadSpeedTestServers(state.speedIpFamily);
  });
  if (state.speedSchedule.enabled) armSpeedSchedule();
  if (state.domainTools.watch.enabled) {
    if (!Number.isFinite(state.domainTools.watch.nextAt) || state.domainTools.watch.nextAt <= 0) state.domainTools.watch.nextAt = Date.now();
    armDomainWatch();
  }
  if (state.monitor.enabled) {
    const current = app.getSettings();
    if (state.monitor.previousAutoRun === null) state.monitor.previousAutoRun = current.autoRun;
    if (state.monitor.previousInterval === null) state.monitor.previousInterval = current.intervalSeconds;
    app.setAutoRun(true, state.monitor.intervalSeconds);
    saveMonitor();
  }

  app.getSupplementalReportData = () => {
    const speed = state.history.speedTests[0];
    if (!speed) return null;
    return {
      internetSpeed: {
        checkedAt: speed.checkedAt,
        provider: speed.provider,
        latencyMs: speed.latencyMs,
        pingMs: speed.pingMs ?? null,
        downloadMbps: speed.downloadMbps,
        uploadMbps: speed.uploadMbps,
      },
    };
  };
})();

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
  };
  const HISTORY_LIMIT = 60;
  const SPEED_HISTORY_LIMIT = 30;
  const PROFILE_LIMIT = 20;
  const PROFILE_SERVER_LIMIT = 96;
  const FAMILY_TEST_SERVER_LIMIT = 128;
  const PROFILE_FORMAT = 'dns-pulse-server-profiles';
  const IPV4_PATTERN = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/;
  const TAB_KEYS = ['history', 'secure', 'families', 'trace', 'speed', 'profiles', 'monitor', 'report'];
  const TEXT = {
    ru: {
      suiteTitle: 'Дополнительные инструменты',
      suiteDescription: 'История измерений, защищённый DNS, IPv4/IPv6, мониторинг и отчёт для поддержки.',
      tabHistory: 'История', tabSecure: 'DoH / DoT', tabFamilies: 'IPv4 / IPv6', tabTrace: 'Маршрут', tabSpeed: 'Скорость', tabProfiles: 'Профили', tabMonitor: 'Мониторинг', tabReport: 'Отчёт',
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
      certValid: 'Сертификат действителен', certInvalid: 'Сертификат недействителен', certExpires: 'до {date} · ещё {days} дн.', certExpired: 'срок действия истёк', certUnknown: 'Срок действия не определён',
      dnssecTitle: 'Проверка DNSSEC домена', dnssecDescription: 'Проверяем домен через Cloudflare DoH с флагом DNSSEC и сверяем результат на подписанном и заведомо ошибочном контрольных доменах. Это проверяет валидацию резолвера, а не заменяет аудит DNS-зоны.', dnssecRun: 'Проверить DNSSEC', dnssecLoading: 'Проверяем домен и контрольные записи…', dnssecInitial: 'DNSSEC пока не проверялся.', dnssecResolverValidates: 'Контрольные проверки показывают, что резолвер валидирует DNSSEC.', dnssecResolverNotValidated: 'Контрольные проверки не подтвердили валидацию DNSSEC.', dnssecSelectedDomain: 'Выбранный домен', dnssecSignedControl: 'Подписанный контроль', dnssecBogusControl: 'Ошибочный контроль', dnssecAdFlag: 'Флаг AD', dnssecRejected: 'Отклонён резолвером', dnssecNotRejected: 'Не отклонён или нет ответа', dnssecRcode: 'Ответ: {rcode}', yes: 'да', no: 'нет',
      familyTitle: 'Отдельные тесты IPv4 и IPv6', familyDescription: 'Проверяем доступность DNS-резолвера отдельно через IPv4 и IPv6. По каждому пути отправляются запросы A и AAAA: тип ответа не зависит от семейства IP, по которому доступен резолвер.', familyRun: 'Сравнить IPv4 / IPv6 и A / AAAA', familyLoading: 'Проверяем адреса резолверов и записи…', familyInitial: 'Запустите сравнение, чтобы увидеть A- и AAAA-ответы по каждому IP-пути.', familyV4Title: 'Путь к DNS-резолверам по IPv4', familyV6Title: 'Путь к DNS-резолверам по IPv6', resolverColumn: 'DNS-резолвер', aRecordsColumn: 'A · IPv4-записи', aaaaRecordsColumn: 'AAAA · IPv6-записи', noFamilyServers: 'Нет выбранных адресов для этого семейства IP.', noRecords: 'NOERROR · записей нет', noDnsReply: 'DNS-ответ не получен',
      traceTitle: 'Трассировка маршрута', traceDescription: 'Показывает сетевые узлы по пути до выбранного DNS-резолвера. Звёздочки означают, что узел не ответил на трассировочный запрос; они не доказывают потерю обычного DNS-трафика.', traceTarget: 'DNS-резолвер', traceRun: 'Построить маршрут', traceLoading: 'Трассируем маршрут…', traceInitial: 'Выберите адрес и запустите трассировку.', traceUnavailable: 'Утилита трассировки недоступна.', traceResolveFailed: 'Не удалось разрешить имя цели в IP-адрес.', traceResolved: 'Целевой IP: {address}',
      speedTitle: 'Тест скорости интернета', speedDescription: 'Тест запускается на компьютере с DNS Pulse. Автоматический режим проверяет публичные узлы LibreSpeed, кратко калибрует два узла с лучшим стабильным HTTP-откликом и ближайший доступный, затем выбирает лучший баланс скорости и задержки. Узел можно выбрать вручную. ICMP ping измеряется отдельно; Cloudflare — резерв авто-режима.', speedRun: 'Запустить тест скорости', speedLoading: 'Проверяем доступные узлы и кратко калибруем до трёх кандидатов, затем показываем скорость и график. Время зависит от количества недоступных узлов и выбранного лимита данных…', speedInitial: 'Тест не запускался.', speedPing: 'ICMP ping', speedPingNoReply: 'ICMP-ответ не получен; сервер может блокировать ping.', speedLatency: 'HTTP-отклик', speedLatencyUnderDownload: 'под загрузкой', speedLatencyUnderUpload: 'под отдачей', speedLatencyAfter: 'после теста', speedRepeatRange: 'Разброс повторов', speedDownload: 'Скорость загрузки', speedUpload: 'Скорость отдачи', speedMbit: 'Мбит/с', speedFailure: 'Ошибка измерения: {error}', speedPartialTransfer: 'Часть потоков не завершилась; скорость рассчитана по успешным.', speedTestComplete: 'Измерение завершено · {time}', speedServer: 'Тестовый узел', speedServerDetails: 'Оператор: {sponsor} · HTTP-отклик {latency} мс', speedServerCommunity: 'Выбран по краткой калибровке скорости и устойчивости HTTP-отклика среди быстрых и ближайших кандидатов.', speedServerManual: 'Узел выбран вручную; доступность проверена перед тестом.', speedServerDistance: 'Оценка по прямой между IP-геолокацией и опубликованным городом узла: {distance} км.', speedServerFallback: 'Резервный узел Cloudflare с автоматической маршрутизацией.', speedTestNote: 'Автоматический режим сравнивает до двух узлов с лучшим стабильным HTTP-откликом и ближайший доступный, кратко проверяет загрузку и отдачу и выбирает лучший измеренный баланс. Калибровочный трафик входит в общий лимит данных. Можно задать семейство IP, число потоков и повторы. HTTP-задержка и ICMP ping измеряются отдельно; задержка также проверяется под загрузкой/отдачей и после них. Трафик, включая случайные данные отдачи, получает оператор узла; маршрут выбирает ОС, Cloudflare — резерв авто-режима.', speedData: 'Передано {bytes} · потоки {completed}/{streams}',
      speedIpFamilyLabel: 'IP-путь', speedIpFamilyAuto: 'Авто', speedIpFamilyV4: 'Только IPv4', speedIpFamilyV6: 'Только IPv6',
      speedStreamCountLabel: 'Потоки', speedStreamOne: '1 · один поток', speedStreamFour: '4 потока', speedStreamEight: '8 потоков',
      speedDataLimitLabel: 'Лимит данных на проход', speedDataLimit25: '25 МБ · экономно', speedDataLimit100: '100 МБ · обычно', speedDataLimit360: '360 МБ · максимум',
      speedRepeatCountLabel: 'Повторы', speedRepeatOne: '1 проход', speedRepeatThree: '3 прохода · медиана и диапазон',
      speedCompareStreams: 'Сравнить 1 и 4 потока', speedCompareFamilies: 'Сравнить IPv4 и IPv6', speedCompareServers: 'Сравнить региональные узлы',
      speedComparisonTitle: 'Сравнение вариантов', speedComparisonEmpty: 'Сначала выберите доступные варианты и запустите сравнение.', speedComparisonError: 'Не удалось выполнить этот вариант: {error}', speedComparisonComplete: 'Сравнение завершено · {time}', speedRepeatComplete: 'Медиана {count} проходов · {time}', speedRepeatPartial: 'Медиана {count} из {total} проходов · {time}; часть попыток не удалась.', speedCompareNeedsServers: 'Нужно минимум два доступных тестовых узла. Обновите список и повторите.',
      speedComparisonVariant: 'Вариант', speedComparisonServer: 'Узел / маршрут', speedComparisonFamily: 'Семейство', speedComparisonStreams: 'Потоки', speedComparisonLatency: 'HTTP RTT', speedRange: 'Диапазон', speedComparisonRouteNote: 'Маршрут выбирает ОС и он может меняться вместе с сетью. Для сравнения потоков и IP-семейств используется тот же узел, если он доступен; сравнение региональных узлов меняет адрес назначения, но не принудительно выбирает маршрут.',
      speedClientContext: 'Устройство: {cores} потоков CPU; память {memory}; браузерная сеть {connection}; экономия данных: {saveData}; страница {visibility}; задержка JS-потока: {lag} мс; CPU процесса DNS Pulse: {cpu}%.',
      speedClientWarning: 'Фоновый трафик других приложений и общую загрузку системы браузер измерить не может. Сравнивайте тесты при близкой нагрузке; высокая задержка потока браузера может указывать на занятое устройство.', speedEventLoopLag: 'Высокая задержка JS-потока ({ms} мс) могла повлиять на график и тест.', pageVisible: 'видима', pageHidden: 'скрыта', pageHiddenDuring: 'была скрыта во время теста',
      speedDataRepeatNote: 'Лимит действует на один проход; повторы могут передать до {total} МБ.',
      speedSaveDataWarning: 'В браузере включена экономия трафика — рекомендуем выбрать лимит 25 МБ.',
      speedBusyDeviceWarning: 'Устройство сообщает мало CPU/памяти; результат может ограничиваться нагрузкой самого устройства.',
      speedLiveTitle: 'Ход измерения скорости', speedLiveCurrent: 'Сейчас', speedLiveStart: 'Начало', speedLiveFinal: 'Итог', speedLiveChart: 'График текущей скорости', speedLiveWaiting: 'Ожидаем первые данные…', speedLiveDownload: 'Загрузка', speedLiveUpload: 'Отдача', speedLiveSelecting: 'Проверяем тестовые узлы…', speedLiveComparingCandidates: 'Калибруем кандидата', speedLiveCandidateProgress: 'Кандидат {index} из {total}: {server}', speedLiveLatency: 'Измеряем HTTP-отклик…', speedLiveCalibration: 'Калибруем каналы…', speedLiveDownloading: 'Измеряем загрузку…', speedLiveUploading: 'Измеряем отдачу…', speedLiveFallback: 'Переходим к резервному узлу…', speedLiveComplete: 'Тест завершён.', speedLiveElapsed: 'Время измерения: {seconds} с',
      profilesTitle: 'Сохранённые профили DNS', profilesDescription: 'Сохраняются выбранные DNS-адреса и параметры теста. Экспортируйте JSON для переноса на другое устройство.', profileName: 'Название профиля', profileNamePlaceholder: 'Например: Домашняя сеть', saveProfile: 'Сохранить профиль', exportProfiles: 'Экспорт JSON', importProfiles: 'Импорт JSON', noProfiles: 'Профилей пока нет.', loadProfile: 'Применить', deleteProfile: 'Удалить', profileSaved: 'Профиль сохранён.', profileLoaded: 'Профиль применён.', profileDeleted: 'Профиль удалён.', profileImportSuccess: 'Импортировано профилей: {count}.', profileExportEmpty: 'Нет профилей для экспорта.', profileInvalid: 'Файл не похож на профиль DNS Pulse или содержит некорректные данные.', profileTooLarge: 'Размер JSON-файла превышает 200 КБ.', profileStorageError: 'Не удалось сохранить данные в локальном хранилище.', profileServersRequired: 'Выберите хотя бы один DNS-сервер перед сохранением профиля.',
      monitorTitle: 'Фоновый мониторинг и уведомления', monitorDescription: 'Пока DNS Pulse открыт, приложение повторяет проверки по расписанию и уведомляет при переходе через порог задержки или доступности.', monitorEnabled: 'Включить мониторинг', monitorInterval: 'Интервал проверок', monitorLatencyLimit: 'Порог DNS RTT p50, мс', monitorAvailabilityLimit: 'Минимум ответивших DNS-серверов, %', monitorNotifyPermission: 'Разрешить уведомления', monitorStatusOff: 'Мониторинг выключен.', monitorStatusOn: 'Мониторинг активен · {interval}.', monitorPermissionGranted: 'Уведомления разрешены.', monitorPermissionDenied: 'Уведомления запрещены браузером; измените разрешение в настройках.', monitorPermissionDefault: 'Разрешение запрашивается только после нажатия кнопки.', monitorUnsupported: 'Этот браузер не поддерживает системные уведомления.', monitorAlertTitle: 'DNS Pulse: проблема DNS', monitorAlertAvailability: 'Успешный DNS-ответ получили от {responded} из {total} серверов ({percent}%).', monitorAlertLatency: 'DNS RTT p50 выше порога: {latency} мс.', monitorRecovered: 'Показатели DNS вернулись в заданные пределы.',
      reportTitle: 'Предпросмотр отчёта поддержки', reportDescription: 'Сначала запустите диагностику. В окне предпросмотра можно включить публичный IP, DNS-адреса и домен по отдельности; по умолчанию чувствительные поля скрыты.', openReport: 'Запустить диагностику и открыть предпросмотр', reportPrivacy: 'Отчёт не отправляется автоматически. Проверьте его и удалите нежелательные сведения перед передачей.',
      actionFailed: 'Не удалось выполнить запрос.', requestTimeout: 'Превышено время ожидания ответа.', copyForSupport: 'Предпросмотр отчёта для поддержки',
    },
    en: {
      suiteTitle: 'Additional tools',
      suiteDescription: 'Run history, secure DNS, IPv4/IPv6, monitoring, and a support report preview.',
      tabHistory: 'History', tabSecure: 'DoH / DoT', tabFamilies: 'IPv4 / IPv6', tabTrace: 'Route trace', tabSpeed: 'Speed test', tabProfiles: 'Profiles', tabMonitor: 'Monitor', tabReport: 'Support report',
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
      certValid: 'Certificate valid', certInvalid: 'Certificate invalid', certExpires: 'until {date} · {days} days left', certExpired: 'certificate expired', certUnknown: 'Expiry date unavailable',
      dnssecTitle: 'DNSSEC check for a domain', dnssecDescription: 'Queries the domain through Cloudflare DoH with DNSSEC enabled and compares signed and known-bogus control names. This checks resolver validation; it is not a full DNS-zone audit.', dnssecRun: 'Check DNSSEC', dnssecLoading: 'Checking the domain and control records…', dnssecInitial: 'DNSSEC has not been checked yet.', dnssecResolverValidates: 'Control checks indicate that the resolver validates DNSSEC.', dnssecResolverNotValidated: 'Control checks did not confirm DNSSEC validation.', dnssecSelectedDomain: 'Selected domain', dnssecSignedControl: 'Signed control', dnssecBogusControl: 'Bogus control', dnssecAdFlag: 'AD flag', dnssecRejected: 'Rejected by resolver', dnssecNotRejected: 'Not rejected or no reply', dnssecRcode: 'Response: {rcode}', yes: 'yes', no: 'no',
      familyTitle: 'Separate IPv4 and IPv6 tests', familyDescription: 'Checks access to DNS resolvers separately over IPv4 and IPv6. Each path sends A and AAAA queries: the answer type is independent of the IP family used to reach the resolver.', familyRun: 'Compare IPv4 / IPv6 and A / AAAA', familyLoading: 'Checking resolver addresses and records…', familyInitial: 'Run the comparison to see A and AAAA answers for each IP path.', familyV4Title: 'DNS resolver path over IPv4', familyV6Title: 'DNS resolver path over IPv6', resolverColumn: 'DNS resolver', aRecordsColumn: 'A · IPv4 records', aaaaRecordsColumn: 'AAAA · IPv6 records', noFamilyServers: 'No selected addresses for this IP family.', noRecords: 'NOERROR · no records', noDnsReply: 'No DNS reply',
      traceTitle: 'Route trace to a resolver', traceDescription: 'Shows network hops on the path to the selected DNS resolver. Asterisks mean a hop did not answer a trace probe; they do not prove DNS traffic is lost.', traceTarget: 'DNS resolver', traceRun: 'Trace route', traceLoading: 'Tracing route…', traceInitial: 'Choose an address and start the trace.', traceUnavailable: 'Traceroute utility is unavailable.', traceResolveFailed: 'Could not resolve the target hostname to an IP address.', traceResolved: 'Resolved target IP: {address}',
      speedTitle: 'Internet speed test', speedDescription: 'The test runs on the computer hosting DNS Pulse. Automatic mode probes public LibreSpeed nodes, briefly calibrates the two most stable low-HTTP-latency candidates plus the nearest reachable node, and chooses a speed/latency balance. You can also choose a node manually. ICMP ping is separate; Cloudflare is an automatic-mode fallback.', speedRun: 'Run speed test', speedLoading: 'Checking reachable nodes and briefly calibrating up to three candidates, then showing the live graph. Duration depends on unreachable nodes and the selected data limit…', speedInitial: 'No speed test has run yet.', speedPing: 'ICMP ping', speedPingNoReply: 'No ICMP reply; the server may block ping.', speedLatency: 'HTTP response time', speedLatencyUnderDownload: 'under download load', speedLatencyUnderUpload: 'under upload load', speedLatencyAfter: 'after test', speedRepeatRange: 'Repeat range', speedDownload: 'Download speed', speedUpload: 'Upload speed', speedMbit: 'Mbps', speedFailure: 'Measurement failed: {error}', speedPartialTransfer: 'Some streams did not finish; speed uses the successful transfers.', speedTestComplete: 'Measurement complete · {time}', speedServer: 'Test server', speedServerDetails: 'Operator: {sponsor} · HTTP response: {latency} ms', speedServerCommunity: 'Selected by brief throughput and HTTP stability calibration among low-latency and nearby candidates.', speedServerManual: 'Manually selected; availability was checked before the test.', speedServerDistance: 'Straight-line estimate between IP geolocation and the node’s published city: {distance} km.', speedServerFallback: 'Cloudflare fallback with automatic network routing.', speedTestNote: 'Automatic mode compares up to two low-latency, stable nodes plus the nearest reachable node, briefly calibrates download/upload, and selects the best measured balance. Candidate calibration traffic is included in the per-pass data limit. Choose IP family, streams, and repetitions. HTTP latency and ICMP ping are separate; latency is also sampled under download/upload load and afterward. The server operator receives test traffic, including random upload data; the OS chooses the route and Cloudflare is an automatic-mode fallback.', speedData: 'Transferred {bytes} · streams {completed}/{streams}',
      speedIpFamilyLabel: 'IP path', speedIpFamilyAuto: 'Auto', speedIpFamilyV4: 'IPv4 only', speedIpFamilyV6: 'IPv6 only',
      speedStreamCountLabel: 'Streams', speedStreamOne: '1 · single stream', speedStreamFour: '4 streams', speedStreamEight: '8 streams',
      speedDataLimitLabel: 'Per-pass data limit', speedDataLimit25: '25 MB · low data', speedDataLimit100: '100 MB · standard', speedDataLimit360: '360 MB · maximum',
      speedRepeatCountLabel: 'Repeats', speedRepeatOne: '1 pass', speedRepeatThree: '3 passes · median and range',
      speedCompareStreams: 'Compare 1 vs 4 streams', speedCompareFamilies: 'Compare IPv4 vs IPv6', speedCompareServers: 'Compare regional nodes',
      speedComparisonTitle: 'Variant comparison', speedComparisonEmpty: 'Choose available variants and start a comparison.', speedComparisonError: 'This variant failed: {error}', speedComparisonComplete: 'Comparison complete · {time}', speedRepeatComplete: 'Median of {count} passes · {time}', speedRepeatPartial: 'Median of {count} of {total} passes · {time}; some attempts failed.', speedCompareNeedsServers: 'At least two reachable test nodes are required. Refresh the list and try again.',
      speedComparisonVariant: 'Variant', speedComparisonServer: 'Node / route', speedComparisonFamily: 'Family', speedComparisonStreams: 'Streams', speedComparisonLatency: 'HTTP RTT', speedRange: 'Range', speedComparisonRouteNote: 'The OS chooses the route and it may change with the network. Stream and IP-family comparisons keep the same node when reachable; regional-node comparison changes the destination, not the OS route selection.',
      speedClientContext: 'Device: {cores} CPU threads; memory {memory}; browser network {connection}; data saver: {saveData}; page {visibility}; JS event-loop delay: {lag} ms; DNS Pulse process CPU: {cpu}%.',
      speedClientWarning: 'The browser cannot measure other apps’ background traffic or total system load. Compare runs at similar load; high browser event-loop delay can mean the device is busy.', speedEventLoopLag: 'High JavaScript event-loop delay ({ms} ms) may have affected the chart and result.', pageVisible: 'visible', pageHidden: 'hidden', pageHiddenDuring: 'was hidden during the test',
      speedDataRepeatNote: 'The limit applies to each pass; repeats may transfer up to {total} MB.',
      speedSaveDataWarning: 'Browser data saver is enabled — a 25 MB limit is recommended.',
      speedBusyDeviceWarning: 'The device reports limited CPU/memory; device load may constrain the result.',
      speedLiveTitle: 'Live speed measurement', speedLiveCurrent: 'Now', speedLiveStart: 'Start', speedLiveFinal: 'Final', speedLiveChart: 'Live speed chart', speedLiveWaiting: 'Waiting for the first samples…', speedLiveDownload: 'Download', speedLiveUpload: 'Upload', speedLiveSelecting: 'Checking test nodes…', speedLiveComparingCandidates: 'Calibrating candidate', speedLiveCandidateProgress: 'Candidate {index} of {total}: {server}', speedLiveLatency: 'Measuring HTTP response time…', speedLiveCalibration: 'Calibrating transfer rates…', speedLiveDownloading: 'Measuring download…', speedLiveUploading: 'Measuring upload…', speedLiveFallback: 'Trying the fallback endpoint…', speedLiveComplete: 'Test complete.', speedLiveElapsed: 'Measurement time: {seconds} s',
      profilesTitle: 'Saved DNS profiles', profilesDescription: 'Saves selected DNS addresses and test settings. Export JSON to move a profile to another device.', profileName: 'Profile name', profileNamePlaceholder: 'For example: Home network', saveProfile: 'Save profile', exportProfiles: 'Export JSON', importProfiles: 'Import JSON', noProfiles: 'No saved profiles yet.', loadProfile: 'Apply', deleteProfile: 'Delete', profileSaved: 'Profile saved.', profileLoaded: 'Profile applied.', profileDeleted: 'Profile deleted.', profileImportSuccess: 'Imported profiles: {count}.', profileExportEmpty: 'There are no profiles to export.', profileInvalid: 'This file is not a DNS Pulse profile or contains invalid data.', profileTooLarge: 'The JSON file exceeds 200 KB.', profileStorageError: 'Could not save data to local storage.', profileServersRequired: 'Select at least one DNS server before saving a profile.',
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
    speedResult: null,
    speedLive: null,
    speedTestRunning: false,
    selectedSpeedServerId: 'auto',
    speedIpFamily: 'auto',
    speedStreamCount: 4,
    speedDataLimitMb: 100,
    speedRepeatCount: 1,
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
    });
  }

  function renderSpeedOptions() {
    const values = {
      ipFamily: state.speedIpFamily,
      streamCount: state.speedStreamCount,
      maxDataMb: state.speedDataLimitMb,
      repeatCount: state.speedRepeatCount,
    };
    $$('[data-speed-option]').forEach((select) => {
      const key = select.dataset.speedOption;
      select.value = String(values[key]);
      select.disabled = state.speedTestRunning;
    });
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
    if (state.speedRepeatCount > 1) warningParts.push(tr('speedDataRepeatNote', { total: state.speedDataLimitMb * state.speedRepeatCount }));
    const note = $('#speedClientContextNote');
    if (note) note.textContent = `${context} ${warningParts.join(' ')}`;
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

        <section class="advanced-panel-content" id="advanced-panel-speed" role="tabpanel" aria-labelledby="advanced-tab-speed" data-adv-panel="speed"${state.activeTab === 'speed' ? '' : ' hidden'}>
          <div class="advanced-panel-heading"><div><h3>${h(tr('speedTitle'))}</h3><p>${h(tr('speedDescription'))}</p></div><button class="advanced-button advanced-button-primary" type="button" data-action="speed-test">${h(tr('speedRun'))}</button></div>
          <p class="advanced-info-note">${h(tr('speedTestNote'))}</p>
          <div class="advanced-speed-options">
            <label class="advanced-field"><span>${h(tr('speedIpFamilyLabel'))}</span><select id="speedIpFamilyOption" data-speed-option="ipFamily"><option value="auto">${h(tr('speedIpFamilyAuto'))}</option><option value="4">${h(tr('speedIpFamilyV4'))}</option><option value="6">${h(tr('speedIpFamilyV6'))}</option></select></label>
            <label class="advanced-field"><span>${h(tr('speedStreamCountLabel'))}</span><select id="speedStreamCountOption" data-speed-option="streamCount"><option value="1">${h(tr('speedStreamOne'))}</option><option value="4">${h(tr('speedStreamFour'))}</option><option value="8">${h(tr('speedStreamEight'))}</option></select></label>
            <label class="advanced-field"><span>${h(tr('speedDataLimitLabel'))}</span><select id="speedDataLimitOption" data-speed-option="maxDataMb"><option value="25">${h(tr('speedDataLimit25'))}</option><option value="100">${h(tr('speedDataLimit100'))}</option><option value="360">${h(tr('speedDataLimit360'))}</option></select></label>
            <label class="advanced-field"><span>${h(tr('speedRepeatCountLabel'))}</span><select id="speedRepeatCountOption" data-speed-option="repeatCount"><option value="1">${h(tr('speedRepeatOne'))}</option><option value="3">${h(tr('speedRepeatThree'))}</option></select></label>
          </div>
          <p id="speedClientContextNote" class="advanced-info-note advanced-speed-context-note"></p>
          <div class="advanced-speed-server-controls">
            <label class="advanced-field" for="advancedSpeedServerSelect"><span>${h(tr('speedServerSelect'))}</span><select id="advancedSpeedServerSelect" data-speed-server-select aria-label="${h(tr('speedServerSelect'))}"><option value="auto">${h(tr('speedAutoOption'))}</option></select></label>
            <button class="advanced-button" type="button" data-action="refresh-speed-servers">${h(tr('speedRefreshServers'))}</button>
          </div>
          <p class="advanced-inline-status advanced-speed-catalog-status" data-speed-server-status aria-live="polite">${h(tr('speedServersChecking'))}</p>
          <p class="advanced-speed-location" data-speed-location>${h(tr('speedLocationPending'))}</p>
          <p class="advanced-speed-nearest" data-speed-nearest></p>
          <p class="advanced-speed-geolocation-note">${h(tr('speedLocationCaveat'))}</p>
          <p class="advanced-info-note advanced-speed-manual-note">${h(tr('speedManualHint'))}</p>
          <div class="advanced-speed-comparisons">
            <button class="advanced-button" type="button" data-action="compare-speed-streams">${h(tr('speedCompareStreams'))}</button>
            <button class="advanced-button" type="button" data-action="compare-speed-families">${h(tr('speedCompareFamilies'))}</button>
            <button class="advanced-button" type="button" data-action="compare-speed-servers">${h(tr('speedCompareServers'))}</button>
          </div>
          <p id="speedStatus" class="advanced-inline-status" aria-live="polite" data-speed-status>${h(tr('speedInitial'))}</p>
          <div class="speed-live-panel" data-speed-live></div>
          <div id="speedResults" class="advanced-speed-results"></div>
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
    renderProfiles();
    renderMonitor();
    renderSecureResults();
    renderDnssecResults();
    renderFamilyResults();
    renderRouteResults();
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
        <td><span class="advanced-certificate ${dohCertificate?.valid ? 'is-good' : (dohCertificate ? 'is-warn' : '')}">${h(certificateStatus(dohCertificate))}</span></td>
        <td><span class="advanced-badge ${dot.className}">${h(dot.text)}</span></td>
        <td><span class="advanced-certificate ${dotCertificate?.valid ? 'is-good' : (dotCertificate ? 'is-warn' : '')}">${h(certificateStatus(dotCertificate))}</span></td>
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
      select.disabled = state.speedTestRunning || state.speedServersLoading;
      select.setAttribute('aria-busy', String(state.speedServersLoading));
    });
    document.querySelectorAll('[data-action="refresh-speed-servers"]').forEach((button) => {
      button.disabled = state.speedTestRunning || state.speedServersLoading;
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
        const response = await requestJson('/api/speed-test/servers', { location: coordinates, ipFamily: family }, 30_000);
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

  function renderSpeedResults() {
    if (!state.speedResult) return;
    const container = $('#speedResults');
    const heroContainer = document.getElementById('heroSpeedResults');
    const heroServer = document.getElementById('heroSpeedServer');
    const result = state.speedResult;
    const rangeDetail = (range) => range && Number.isFinite(range.min) && Number.isFinite(range.max)
      ? `${tr('speedRepeatRange')}: ${number(range.min)}–${number(range.max)} ${tr('speedMbit')}`
      : '';
    const transferDetail = (bytes, transfer, range) => [
      transfer ? tr('speedData', { bytes: formatBytes(bytes), completed: transfer.completedStreams || 0, streams: transfer.streams || 0 }) : '',
      rangeDetail(range),
    ].filter(Boolean).join(' · ');
    const ping = result.icmpPing;
    const pingValue = ping?.reachable && Number.isFinite(ping.ms) ? `${number(ping.ms)} ms` : '—';
    const pingDetail = ping?.reachable
      ? `${ping.replies ?? 0}/${ping.attempts ?? 3} ${app.getLanguage() === 'en' ? 'replies' : 'ответа'}${Number.isFinite(ping.lossPercent) && ping.lossPercent > 0 ? ` · ${number(ping.lossPercent, 0)}% loss` : ''}`
      : tr('speedPingNoReply');
    const downloadValue = result.downloadMbps == null ? '—' : `${number(result.downloadMbps)} ${tr('speedMbit')}`;
    const uploadValue = result.uploadMbps == null ? '—' : `${number(result.uploadMbps)} ${tr('speedMbit')}`;
    const serverName = getSpeedServerName(result) || result.serverName || result.provider || '';
    const serverLatency = Number.isFinite(result.serverPingMs) ? result.serverPingMs : result.latencyMs;
    const serverLatencyText = serverLatency == null ? '—' : number(serverLatency);
    const isFallback = result.serverSelection === 'cloudflare-anycast-fallback';
    const isManual = result.serverSelection === 'manual';
    const diagnosticNote = tr(isFallback ? 'speedDiagnosticFallback' : (isManual ? 'speedDiagnosticManual' : 'speedDiagnosticAutomatic'));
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
    const serverCard = serverName
      ? `<article class="advanced-speed-server${isFallback ? ' is-fallback' : ''}"><div class="advanced-speed-server-copy"><span>${h(tr('speedServer'))}</span><strong>${h(serverName)}</strong><small>${h(tr('speedServerDetails', { sponsor: result.serverSponsor || result.provider || '—', latency: serverLatencyText }))}</small>${distanceDetail}</div><span class="advanced-speed-server-badge">${h(tr(isFallback ? 'speedServerFallback' : (isManual ? 'speedServerManual' : 'speedServerCommunity')))}</span></article>`
      : '';
    const latencyDetail = result.latency
      ? `${tr('speedLatencyUnderDownload')}: ${number(result.latency.underDownloadLoad?.ms)} ms · ${tr('speedLatencyUnderUpload')}: ${number(result.latency.underUploadLoad?.ms)} ms · ${tr('speedLatencyAfter')}: ${number(result.latency.afterLoad?.ms)} ms`
      : '';
    const advancedCards = [
      [tr('speedPing'), pingValue, '', pingDetail],
      [tr('speedLatency'), result.latencyMs == null ? '—' : `${number(result.latencyMs)} ms`, result.latency?.error, latencyDetail],
      [tr('speedDownload'), downloadValue, result.download?.error, transferDetail(result.downloadBytes, result.download, result.repeatRange?.download)],
      [tr('speedUpload'), uploadValue, result.upload?.error, transferDetail(result.uploadBytes, result.upload, result.repeatRange?.upload)],
    ];
    if (container) {
      container.innerHTML = `${serverCard}<p class="advanced-speed-diagnostic-note">${h(diagnosticNote)}</p>${selectionDetails}${advancedCards.map(([label, value, error, detail]) => `<article class="advanced-speed-card"><span>${h(label)}</span><strong>${h(value)}</strong>${detail ? `<small class="advanced-speed-detail">${h(detail)}</small>` : ''}${error ? `<small class="advanced-speed-error">${h(error === 'PARTIAL_TRANSFER' ? tr('speedPartialTransfer') : tr('speedFailure', { error }))}</small>` : ''}</article>`).join('')}`;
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
    container.innerHTML = `<h4>${h(tr('speedComparisonTitle'))}</h4><div class="advanced-table-scroll"><table class="advanced-table"><thead><tr><th>${h(tr('speedComparisonVariant'))}</th><th>${h(tr('speedComparisonServer'))}</th><th>${h(tr('speedComparisonFamily'))}</th><th>${h(tr('speedComparisonStreams'))}</th><th>${h(tr('speedComparisonLatency'))}</th><th>${h(tr('downloadColumn'))}</th><th>${h(tr('uploadColumn'))}</th></tr></thead><tbody>${rows}</tbody></table></div><p>${h(tr('speedComparisonRouteNote'))}</p>`;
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
    $$('[data-action="speed-test"]').forEach((button) => {
      setButtonBusy(button, busy, tr('speedLoading'));
    });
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

  function aggregateSpeedResults(results) {
    const values = (key) => results.map((result) => result?.[key]).filter(Number.isFinite);
    const range = (samples) => samples.length ? { min: Math.min(...samples), max: Math.max(...samples), median: median(samples) } : null;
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
      dataLimitBytes: sum('dataLimitBytes'),
      repeatCount: results.length,
      repeatRange: results.length > 1 ? { download: downloadRange, upload: uploadRange, latency: latencyRange } : null,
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
        maxEventLoopLagMs,
      },
    };
  }

  function makeSpeedTestBody(plan, selectedServerId) {
    const location = getApproximateSpeedLocation();
    const coordinates = Number.isFinite(location?.latitude) && Number.isFinite(location?.longitude)
      ? { latitude: location.latitude, longitude: location.longitude }
      : null;
    const selected = Object.hasOwn(plan, 'selectedServerId')
      ? plan.selectedServerId
      : (state.selectedSpeedServerId === 'auto' ? null : state.selectedSpeedServerId);
    return {
      selectedServerId: selectedServerId ?? selected,
      location: coordinates,
      ipFamily: plan.ipFamily ?? state.speedIpFamily,
      streamCount: plan.streamCount ?? state.speedStreamCount,
      maxDataMb: state.speedDataLimitMb,
    };
  }

  async function runSpeedPlans(button, plans, mode = 'repeat') {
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
    const shouldPinServer = mode !== 'servers';
    let pinnedServerId = shouldPinServer && state.selectedSpeedServerId !== 'auto' ? state.selectedSpeedServerId : null;
    try {
      for (let index = 0; index < plans.length; index += 1) {
        const plan = plans[index];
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
        try {
          const body = makeSpeedTestBody(plan, shouldPinServer ? pinnedServerId : null);
          result = await requestSpeedTestStream(body, handleSpeedProgress, 180_000);
        } catch (caught) {
          error = caught?.message || tr('actionFailed');
        }
        const clientDiagnostics = stopDiagnostics();
        if (result) {
          result.clientDiagnostics = clientDiagnostics;
          entries.push({ label: plan.label || `${index + 1}`, result, error: null });
          if (shouldPinServer && !pinnedServerId && result.serverSelection !== 'cloudflare-anycast-fallback'
            && typeof result.serverId === 'string' && result.serverId) {
            pinnedServerId = result.serverId;
          }
        } else {
          entries.push({ label: plan.label || `${index + 1}`, result: null, error });
        }
      }
      const successes = entries.filter((entry) => entry.result).map((entry) => entry.result);
      if (!successes.length) {
        if (mode !== 'repeat') {
          state.speedComparison = { mode, entries };
          renderSpeedComparison();
        }
        throw new Error(entries[0]?.error || tr('actionFailed'));
      }
      if (mode === 'repeat') {
        const aggregated = aggregateSpeedResults(successes);
        addSpeedHistory(aggregated);
        setSpeedStatus(successes.length < plans.length
          ? tr('speedRepeatPartial', { count: successes.length, total: plans.length, time: dateTime(aggregated.checkedAt) })
          : (successes.length > 1
            ? tr('speedRepeatComplete', { count: successes.length, time: dateTime(aggregated.checkedAt) })
            : tr('speedTestComplete', { time: dateTime(aggregated.checkedAt) })));
      } else {
        state.speedComparison = { mode, entries };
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
        setSpeedStatus(tr('speedComparisonComplete', { time: dateTime(new Date().toISOString()) }));
      }
    } catch (error) {
      if (state.speedLive) {
        state.speedLive.running = false;
        state.speedLive.endedAt = Date.now();
        state.speedLive.phase = 'error';
        state.speedLive.error = error.message || tr('actionFailed');
        renderSpeedLive();
      }
      setSpeedStatus(error.message || tr('actionFailed'), true);
      if (state.selectedSpeedServerId !== 'auto') loadSpeedTestServers(state.speedIpFamily);
    } finally {
      clearInterval(liveRefreshTimer);
      state.speedTestRunning = false;
      setSpeedControlsBusy(false);
      renderSpeedOptions();
    }
  }

  async function runSpeedTest(button) {
    if (state.selectedSpeedServerId !== 'auto'
      && state.speedServersFamily === state.speedIpFamily
      && state.speedServersCheckedAt
      && !state.speedServers.some((server) => server.id === state.selectedSpeedServerId)) {
      setSpeedStatus(tr('speedManualUnavailable'), true);
      return;
    }
    const count = state.speedRepeatCount;
    const label = app.getLanguage() === 'en' ? 'Pass' : 'Проход';
    const plans = Array.from({ length: count }, (_, index) => ({
      label: count > 1 ? `${label} ${index + 1}` : tr('speedTitle'),
      ipFamily: state.speedIpFamily,
      streamCount: state.speedStreamCount,
    }));
    return runSpeedPlans(button, plans, 'repeat');
  }

  async function runSpeedComparison(button, comparisonMode) {
    if (state.speedTestRunning) return;
    let plans = [];
    if (comparisonMode === 'streams') {
      plans = [
        { label: tr('speedStreamOne'), streamCount: 1, ipFamily: state.speedIpFamily },
        { label: tr('speedStreamFour'), streamCount: 4, ipFamily: state.speedIpFamily },
      ];
    } else if (comparisonMode === 'families') {
      plans = [
        { label: 'IPv4', ipFamily: 4, streamCount: state.speedStreamCount },
        { label: 'IPv6', ipFamily: 6, streamCount: state.speedStreamCount },
      ];
    } else if (comparisonMode === 'servers') {
      if (state.speedServersFamily !== state.speedIpFamily || !state.speedServersCheckedAt) await loadSpeedTestServers(state.speedIpFamily);
      const servers = state.speedServers.slice(0, 3);
      if (servers.length < 2) {
        setSpeedStatus(tr('speedCompareNeedsServers'), true);
        return;
      }
      plans = servers.map((server, index) => ({
        label: `${index + 1}. ${getSpeedServerName(server) || server.name}`,
        selectedServerId: server.id,
        ipFamily: state.speedIpFamily,
        streamCount: state.speedStreamCount,
      }));
    }
    if (!plans.length) return;
    return runSpeedPlans(button, plans, comparisonMode);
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
    else if (action === 'family-test') runFamilyTest(button);
    else if (action === 'trace-route') runRouteTrace(button);
    else if (action === 'speed-test') runSpeedTest(button);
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

  function handleChange(event) {
    const target = event.target;
    if (target.matches('[data-speed-option]')) {
      const previousFamily = state.speedIpFamily;
      if (target.dataset.speedOption === 'ipFamily') state.speedIpFamily = ['auto', '4', '6'].includes(target.value) ? target.value : 'auto';
      else if (target.dataset.speedOption === 'streamCount') state.speedStreamCount = [1, 4, 8].includes(Number(target.value)) ? Number(target.value) : 4;
      else if (target.dataset.speedOption === 'maxDataMb') state.speedDataLimitMb = [25, 100, 360].includes(Number(target.value)) ? Number(target.value) : 100;
      else if (target.dataset.speedOption === 'repeatCount') state.speedRepeatCount = [1, 3].includes(Number(target.value)) ? Number(target.value) : 1;
      saveSpeedOptions();
      renderSpeedOptions();
      if (previousFamily !== state.speedIpFamily) loadSpeedTestServers(state.speedIpFamily);
    } else if (target.matches('[data-secure-provider]')) {
      if (target.checked) state.secureProviderIds.add(target.dataset.secureProvider);
      else state.secureProviderIds.delete(target.dataset.secureProvider);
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
  root.addEventListener('change', handleChange);
  root.addEventListener('keydown', handleKeyDown);
  window.addEventListener('dnspulse:test-complete', (event) => recordDnsRun(event.detail || {}));
  window.addEventListener('dnspulse:servers-change', renderTraceTargets);
  window.addEventListener('dnspulse:approximate-location', () => loadSpeedTestServers(state.speedIpFamily));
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
  if (app.isExternalIpChecked?.()) loadSpeedTestServers();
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

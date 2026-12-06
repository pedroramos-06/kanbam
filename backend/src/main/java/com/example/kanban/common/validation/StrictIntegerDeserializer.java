package com.example.kanban.common.validation;

import tools.jackson.core.JacksonException;
import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonToken;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.ValueDeserializer;

/**
 * Accepts only JSON integer literals. Jackson would otherwise truncate
 * {@code 1.5} to {@code 1} and coerce {@code "3"} to {@code 3}, letting a
 * non-integer WIP limit pass bean validation.
 */
public final class StrictIntegerDeserializer extends ValueDeserializer<Integer> {

    @Override
    public Integer deserialize(JsonParser parser, DeserializationContext context) throws JacksonException {
        if (!parser.hasToken(JsonToken.VALUE_NUMBER_INT)) {
            context.reportWrongTokenException(
                    Integer.class, parser.currentToken(), "expected a JSON integer literal");
        }
        return parser.getIntValue();
    }
}
